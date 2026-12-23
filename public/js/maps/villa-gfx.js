// Villa scenery: the house, its terraces, pool, garden and street are the model ("Modern Coastal Hillside Villa" by Visthetique,
// CC BY 4.0, prepared by tools/villa_kit.py); the basement's rooms are the game's (walls, floors, ceilings from the map). This adds
// the land round the model's plot, the coast road below it, the cliff and the sea beyond, hills behind, the lamps, and the loose
// furniture from "Modern Furniture Pack" by Udon-San (CC BY 4.0, tools/villa_furn.py) where the map asks for a p* piece. The
// sea is our own, as on the mansion. The spa's hot tub is "Simple Hot Tub" by shirlanne (CC BY 4.0, tools/villa_tub.py). Two
// looks: day, night.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats, cheapGlass } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { addScreen, screensTick, screensStop } from './screens.js';
import { fireVoice } from '../audio.js';
import { gfxMode } from '../store/gfxmode.js';
import { H, FURNITURE, YARD, FRONT, POOL, VAN } from '../core/maps/villa.js';
import { placeVan, vanTick, vanStop } from './van.js';

let tod = 'night', glowMats = [];
// lamps [x, y, z, intensity, range]: the living room, the kitchen, the east rooms, the bedrooms, the basement hall and rooms, the
// garage, the porch, the terrace
// q251: recessed downlights like the other maps' (a lit disc in a steel ring) on the living floor's ceiling (y 3.09) and the bedroom
// floor's (y 6.28), wherever the model has a ceiling there clear of its walls (worked out from the model)
const POTS = [[3.09, [[2.9, 7.3], [2.9, 11.7], [2.9, 13.9], [5.3, 7.3], [5.3, 11.7], [5.3, 16.1], [7.7, 7.3], [7.7, 9.5], [7.7, 11.7], [7.7, 13.9], [7.7, 16.1], [10.1, 7.3], [10.1, 9.5], [12.5, 7.3], [12.5, 9.5], [12.5, 11.7], [14.9, 7.3], [14.9, 9.5], [17.3, 7.3], [17.3, 9.5], [19.7, 7.3], [19.7, 9.5], [19.7, 13.9]]], [6.28, [[2.9, 7.3], [2.9, 9.5], [5.3, 7.3], [5.3, 9.5], [5.3, 11.7], [7.7, 7.3], [10.1, 7.3], [10.1, 9.5], [10.1, 11.7], [10.1, 16.1], [12.5, 7.3], [12.5, 9.5], [12.5, 11.7], [12.5, 13.9], [12.5, 16.1], [14.9, 7.3], [14.9, 9.5], [17.3, 7.3], [17.3, 9.5], [17.3, 13.9], [17.3, 16.1], [19.7, 16.1]]]];
// the fireplace: the fire in its glass box (x, z of the middle, the hearth's height), and the chimney breast's
const FIRE = { x: 13.75, z: 8.82, y: 0.32, w: 0.5, d: 1.3 };
const LAMPS = [[7, 2.7, 9.8, 7, 10], [15.4, 2.7, 9.8, 7, 10], [5.6, 2.7, 15.4, 5, 8], [20.44, 2.7, 11.2, 5, 8], [4.0, 6.0, 9.2, 5, 7], [8.1, 6.0, 9.3, 5, 7], [13.9, 6.0, 9.0, 5, 8], [16.9, 6.0, 10.4, 4, 7], [20.72, 5.9, 11.9, 5, 8], [5.3, 6.0, 12.9, 4, 7],
  [5.6, -0.6, 11.9, 5, 9], [18.2, -0.6, 11.9, 5, 9], [4.9, -0.6, 7, 4, 7], [12.6, -0.6, 6.3, 5, 8], [21, -0.6, 2.1, 4, 7], [20.3, -0.6, 7.7, 4, 7], [4.9, -0.6, 16.8, 5, 9], [17.5, -0.6, 15.12, 4, 7],
  [11.48, 2.8, 19.6, 4, 8], [11.2, 2.5, 2.1, 5, 10]];
const DAY = {
  sky: [[0, '#3f78c4'], [0.3, '#84b2e4'], [0.45, '#c2d8ee'], [0.5, '#d4e0ea'], [1, '#d4e0ea']], skyR: 300, moon: [160, 140, -40],
  fog: [0xcddbe6], fogD: [0.003, 0.006], sunAt: [8, 6], sunFrom: [40, 70, 30], shadow: 40, sunCol: 0xfff0d8, sunK: 1.5, hemi: 1.4, hemiSky: 0xdde8f6, hemiGround: 0x8a8070,
  hillColor: 0x7c8a6c, lamps: LAMPS,
};
// q278: sunset, the sun low in the west raking the front of the house, the lamps on
const DUSK = {
  sky: [[0, '#24305c'], [0.24, '#4b4f86'], [0.38, '#9a7ea4'], [0.45, '#e9a28a'], [0.49, '#ffc98a'], [0.5, '#ffe0a6'], [0.53, '#7a6a5a'], [1, '#3a3430']], skyR: 300, moon: [150, 140, 200],
  fog: [0xc29a86], fogD: [0.0025, 0.005], sunAt: [8, 6], sunFrom: [-160, 24, 45], shadow: 45, sunCol: 0xffa064, sunK: 1.25, hemi: 1.05, hemiSky: 0xb7a8d0, hemiGround: 0x6e6660,
  hillColor: 0x4a4048, lamps: LAMPS,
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
  // (q311: a set per piece and storey, so the storeys you cannot see are left out of the frame: storeys.js)
  const lists = {};
  for (const f of FURNITURE) { const [fl, x0, z0, x1, z1, h, kind, face = '+z'] = f; if (!/^p[a-z0-9]+$/.test(kind) || kind === 'pool') continue; const key = kind.slice(1) + '@' + fl; (lists[key] = lists[key] || []).push({ x: (x0 + x1) / 2, y: fl * H, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, face }); }
  for (const [key, list] of Object.entries(lists)) {
    const parts = by[key.split('@')[0]]; if (!parts) continue;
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
// a flame's picture: soft tongues of yellow to orange to dark red, drawn once on a canvas
function flameTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 7; i++) { const x = 10 + i * 7.3 + (i % 2) * 3, w = 10 + (i % 3) * 4, top = 18 + (i * 37 % 40);
    const gr = g.createLinearGradient(0, 128, 0, top); gr.addColorStop(0, 'rgba(255,240,170,0.95)'); gr.addColorStop(0.35, 'rgba(255,170,40,0.85)'); gr.addColorStop(0.75, 'rgba(220,70,10,0.5)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, 128); g.quadraticCurveTo(x - w / 2, top + 40, x, top); g.quadraticCurveTo(x + w / 2, top + 40, x + w / 2, 128); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let fire = null;
export default {
  merge: 'byName',
  get env() { return tod === 'night' ? NIGHT : tod === 'dusk' ? DUSK : DAY; },
  envs: { day: DAY, dusk: DUSK, night: NIGHT },
  setTod(t) { tod = t === 'day' || t === 'dusk' ? t : 'night'; },
  // the pack's pieces draw nothing of the game's own (placeFurniture puts the model there); their collision is the map's box
  furn: { psofa3: none, pdesk: none, ptable1: none, ptable2: none, ptable3: none, parmchair: none, pframechair: none, pcorner: none, ptub: none,
    // the cinema's screen on the wall the sofas face: a thin dark case, the picture lit
    tv: ({ P, len, h }) => { P('fascia', 0, len, 0, 0.07, 0.85, h); P('tvscreen', 0.06, len - 0.06, 0.07, 0.076, 0.91, h - 0.06); },
    // q251: the ensuite. A floating vanity with a white basin set in it and a steel tap, a mirror over it
    vanity: ({ P, len, dep, h }) => { P('walnut', 0, len, 0, dep, h - 0.42, h - 0.04); P('porcelain', 0.12, len - 0.12, 0.08, dep - 0.06, h - 0.04, h + 0.1);
      P('basin', 0.18, len - 0.18, 0.14, dep - 0.12, h + 0.095, h + 0.102, 'Y'); P('steel', len / 2 - 0.02, len / 2 + 0.02, 0.03, 0.07, h + 0.1, h + 0.3); P('steel', len / 2 - 0.02, len / 2 + 0.02, 0.03, 0.18, h + 0.27, h + 0.3);
      P('mirror', 0.05, len - 0.05, 0, 0.015, h + 0.35, h + 1.15); },
    // a wall-hung toilet: the cistern panel against the wall, the bowl out from it, a seat
    toilet: ({ P, len, dep }) => { P('lacquer', 0, len, 0, 0.14, 0, 1.1); P('steel', len / 2 - 0.1, len / 2 + 0.1, 0.139, 0.145, 0.92, 1.0); P('porcelain', 0.06, len - 0.06, 0.14, dep, 0.18, 0.38); P('porcelain', 0.04, len - 0.04, 0.16, dep, 0.38, 0.41); },
    // a walk-in shower: a tray, a glass screen on the open side, a rain head on its arm, a mixer
    shower: ({ P, len, dep, h }) => { P('porcelain', 0, len, 0, dep, 0, 0.06); P('basin', 0.1, len - 0.1, 0.1, dep - 0.1, 0.059, 0.062, 'Y'); P('showerglass', 0, 0.02, 0.06, dep, 0.06, h - 0.05); P('steel', 0, 0.03, 0.06, dep, h - 0.07, h - 0.04);
      P('steel', len / 2 - 0.015, len / 2 + 0.015, 0, 0.35, h - 0.12, h - 0.09); P('steel', len / 2 - 0.12, len / 2 + 0.12, 0.2, 0.44, h - 0.14, h - 0.12); P('steel', len / 2 - 0.05, len / 2 + 0.05, 0, 0.06, 1.05, 1.2); } },
  // (q251: the leaves reach 8 cm into the model's frames: shut, a door left a seam to see through)
  leafOver: 0.08,
  // only the basement's walls are the game's: in the house the model's walls stand round its doors
  skipWall: w => w.f >= 0,
  load() {
    const get = url => new Promise(res => new ObfLoader().load(url, g => res(g.scene), undefined, () => res(null)));
    // (q271: and the fireplace's flames, with their animation: models/villa/fire.blx, tools/fire_extract.py)
    const getG = url => new Promise(res => new ObfLoader().load(url, g => res(g), undefined, () => res(null)));
    return Promise.all([...['models/villa/house.glb', 'models/villa/furn.glb', 'models/villa/tub.glb'].map(get), getG('models/villa/fire.glb')]).then(([house, furn, tub, flames]) => {
      // the spa's hot tub joins the furniture pack's pieces (placed and stretched the same way)
      const t = tub && tub.getObjectByName('tub'); if (furn && t) furn.add(t);
      glowMats = []; const root = new THREE.Group();
      // the model's panes take the game's own glass (q227: its plain see-through glass had no sheen beside the game's panes)
      const glassM = sheen({ color: 0x0b1216, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }, 'glass');
      if (house) house.traverse(o => { if (!o.isMesh) return;
        if (o.material.userData && o.material.userData.kind === 'glass') { o.userData.full = glassM; o.userData.cheap = cheapGlass(glassM); o.material = gfxMode() !== 'quality' ? o.userData.cheap : glassM;
          o.receiveShadow = false; o.castShadow = false; o.renderOrder = 2; o.matrixAutoUpdate = false; o.updateMatrix(); return; }
        const m = o.material;
        // (q251: the stair's handrail showed holes from below: its faces seen from both sides)
        if (m.name === 'Wood049' || m.name === 'WindowFrame') m.side = THREE.DoubleSide;
        m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m);
        if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
        if ((m.emissive && m.emissive.getHex()) || m.emissiveMap) glowMats.push(m);
        o.receiveShadow = true; o.castShadow = !m.transparent; o.matrixAutoUpdate = false; o.updateMatrix();
        if (m.isMeshStandardMaterial) { const c = cheapOf(m); o.userData.full = m; o.userData.cheap = c; if (gfxMode() !== 'quality') o.material = c; if (c.emissive.getHex()) glowMats.push(c); } });
      if (house) root.add(house);
      if (furn) root.add(placeFurniture(furn));
      // the fire in the glass box, and its flickering light (tick). q271: the flames are "Fireplace Animated" (tamminen, CC BY 4.0):
      // its flame cards and their animation, turned so its width runs along the box (z), fitted to the box and stood on the hearth,
      // warmed to orange and added to what is behind (its own pale yellow read as cardboard).
      // Without the file: the crossed flame cards drawn here, flickering
      { const g = new THREE.Group(); g.position.set(FIRE.x, FIRE.y, FIRE.z); const cards = []; let mixer = null;
        // (q272: kept out of the draw-call merge, merge.js: baked into place, the animated flames stood still)
        g.userData.noMerge = true;
        if (flames && flames.scene) {
          const f = flames.scene; f.rotation.y = Math.PI / 2; f.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(f), sz = bb.getSize(new THREE.Vector3()), k = Math.min(FIRE.d * 0.85 / Math.max(sz.z, 1e-3), FIRE.w * 0.9 / Math.max(sz.x, 1e-3), 0.55 / Math.max(sz.y, 1e-3));
          f.scale.setScalar(k); f.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(f), c = b2.getCenter(new THREE.Vector3());
          f.position.set(-c.x, -b2.min.y + 0.03, -c.z);
          f.traverse(o => { if (!o.isMesh) return; const m = o.material; if (m.emissive) m.emissive.setRGB(1, 0.42, 0.06); if (m.color) m.color.setRGB(1, 0.35, 0.03); m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.side = THREE.DoubleSide; m.toneMapped = false; o.renderOrder = 6; o.frustumCulled = false; });
          g.add(f); if (flames.animations && flames.animations.length) { mixer = new THREE.AnimationMixer(f); for (const a of flames.animations) mixer.clipAction(a).play(); }
        } else {
          const tx = flameTex(), fm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
          for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(FIRE.d * (i ? 0.8 : 1), 0.45), fm); m.position.y = 0.22; m.rotation.y = Math.PI / 2 + (i - 1) * 0.5; m.position.z = (i - 1) * 0.12; m.renderOrder = 6; g.add(m); cards.push(m); }
        }
        const bed = new THREE.Mesh(new THREE.BoxGeometry(FIRE.w * 0.7, 0.04, FIRE.d * 0.85), new THREE.MeshBasicMaterial({ color: 0x3a1a0a })); bed.position.y = 0.02; g.add(bed);
        const light = new THREE.PointLight(0xff8a3a, 2.2, 6, 2); light.position.set(0.5, 0.5, 0); g.add(light);
        root.add(g); fire = { cards, light, mixer, t: 0, flames: g.children.filter(c => c !== light) }; }
      // q278: the squad's van on the verge by the street, its light bar flashing
      return placeVan(root, VAN).then(() => root);
    });
  },
  // (q312: the flames, 12 cards, were drawn from the street too)
  nearOnly: () => fire ? fire.flames.map(o => ({ o, d: 17 })) : [],
  noCast: ['asphalt', 'roadline', 'lawn', 'cliff'],
  outer: () => 'stone',
  inner: w => 'plaster',
  // q251: every way into the house a glass door (as the casino's), its kitchen door too
  door: d => d.roll ? 'garage' : d.exterior ? 'glassdoor' : 'door',
  mats(M) {
    if (M.lawn) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      lawn: S(tex('#5f6b3e', 4000, grid(1, 1, 'rgba(40,50,20,0.15)')), 'matte'), asphalt: S(tex('#3a3c3f', 9000), 'matte'), roadline: sheen({ color: 0xe8e8e0 }, 'matte'),
      cliff: S(tex('#8a7a66', 2400, grid(1, 2, 'rgba(60,50,40,0.35)', true)), 'matte'),
      garage: S(tex('#c9c9c4', 1500), 'satin'), tvscreen: new THREE.MeshBasicMaterial({ color: 0x07080a }),
      glassdoor: sheen({ color: 0x1a2228, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }, 'glass'),
      porcelain: sheen({ color: 0xf2f2ee }, 'polished'), basin: sheen({ color: 0xdcdcd6 }, 'polished'), mirror: sheen({ color: 0x9aa6ae }, 'polished'),
      showerglass: sheen({ color: 0x2a3a40, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }, 'glass'),
      // the pool made deep: pale mosaic walls and floor, the water a blue body seen through the basement's windows
      mosaic: S(tex('#7fb4c4', 1200, grid(24, 24, 'rgba(255,255,255,0.35)')), 'polished'),
      deepwater: new THREE.MeshLambertMaterial({ color: 0x1f8fb0, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
    });
  },
  look(night) { for (const m of glowMats) m.emissiveIntensity = night ? 0.15 : 1; },
  dispose() { screensStop(); vanStop(); if (fire && fire.voice) { fire.voice.stop(); fire.voice = null; } },
  tick(dt, ctx) { screensTick(ctx && ctx.head); if (!fire) return; fire.t += dt; const t = fire.t; vanTick(t); if (fire.mixer) fire.mixer.update(dt);
    fire.cards.forEach((m, i) => { m.scale.y = 0.85 + 0.25 * Math.sin(t * (7 + i * 2.3) + i) * Math.sin(t * 3.1 + i * 1.7); m.scale.x = 1 + 0.08 * Math.sin(t * 5 + i); m.position.y = 0.22 * m.scale.y; });
    fire.light.intensity = 1.9 + 0.5 * Math.sin(t * 11) * Math.sin(t * 6.3) + 0.2 * Math.sin(t * 23);
    // q274: its crackle and roar (audio.js fireVoice), from the flames; heard muffled and low from the other floors
    if (!fire.voice) fire.voice = fireVoice();
    const head = ctx && ctx.head && ctx.head.pos;
    if (fire.voice && head) { const same = Math.abs(head.y - (FIRE.y + 1.2)) < 1.9; fire.voice.set(FIRE.x, FIRE.y + 0.3, FIRE.z, same ? 0.75 : 0.12, !same); } },
  scenery({ b, root, hills, hillM, ALL }) {
    // the Pitside trailer on the cinema's screen (16:9 in the middle of the wide case; its sound fills the room)
    addScreen(root, 1.334, -H + 1.725, 7.0, 2.88, Math.PI / 2, { sound: 8, bezel: 0 });
    // q267: and on a TV over the living room's fireplace (on the chimney's face, x 13.37), silent
    addScreen(root, 13.35, 1.78, 8.85, 1.2, -Math.PI / 2);
    const flat = (m, x0, x1, z0, z1, y, s = 0.2) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    // beside and over the front door, where the model's own leaf was
    for (const [x0, x1, y0, y1] of FRONT.panels) b('walnut').box(x0, x1, y0, y1, FRONT.z0, FRONT.z1);
    // the downlights: a lit disc in a steel ring, just under the model's ceiling
    for (const [cy, list] of POTS) for (const [x, z] of list) { b('glow').disc(x, cy - 0.006, z, 0.08); b('steel').disc(x, cy - 0.004, z, 0.1, 16, -1, 0.08); }
    // the deep pool: its basin (walls and floor in mosaic, from the coping down) and its water as a body, the basement's windows
    // on its south side
    { const P = POOL, top = -0.04, t = 0.12;
      // (q253: solid walls, every face: seen from outside, a one-sided wall let you see through the infinity edge to the far side)
      b('mosaic').box(P.x0 - t, P.x0, P.y0 - t, top, P.z0 - t, P.z1, ALL, 1); b('mosaic').box(P.x1, P.x1 + t, P.y0 - t, top, P.z0 - t, P.z1, ALL, 1);
      b('mosaic').box(P.x0, P.x1, P.y0 - t, top, P.z0 - t, P.z0, ALL, 1); b('mosaic').box(P.x0, P.x1, P.y0 - t, P.y0, P.z0, P.z1, ALL, 1);
      // (the water stops short of the basement's glass and the walls: faces a few mm apart flickered)
      b('deepwater').box(P.x0 + 0.03, P.x1 - 0.03, P.y0 + 0.03, P.y1, P.z0 + 0.03, P.z1 - 0.08, 'xXyzZ', 1); }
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

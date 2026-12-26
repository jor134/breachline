// Cruise ship scenery: the MS Locker of Davy Jones Cruises (an invented line) at night in mid-ocean. The ship is the model
// (models/cruise, tools/cruise_kit.py, plain colours); this builds what the game plays in and around: the sea, the line's name on the
// hull, the rooms' finishes and furniture (theatre seats and curtain, slot machines and card tables, generator sets), the rails, the
// signs, the helicopter, the deck party (q314). Power cut (MAIN BREAKER in the engine room) darkens the public decks.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats } from '../mats.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';
import { ObfLoader } from '../store/obf.js';
import { setRotor, setVenueMusic, setVenueMix, venueLevel } from '../audio.js';
import { makeDancers } from './club-crowd.js';
import { addScreen, screensTick, screensStop } from './screens.js';
import casinoGfx from './casino-gfx.js';   // (q248: the casino map's slot machines, with their spinning reels, and its tables)
import { H, HELI, ROPES, FLY, YE, Y6, Y7, YP, SEA, BLOCK, inHeli, POOL, TRELLIS, FLOOR, DJ, PARTY, DANCERS, FURNITURE } from '../core/maps/cruise.js';

let heli = null, glows = [], seaM = null, MATSREF = null;
// the deck party (q314): its root (left out whole when you are below deck), the crowd, the lit floor, what flashes with the music
let party = null, dancers = null, lit = null, ledMats = [], mix = { g: -1, c: -1 };
// lamps: [x, y, z, intensity, range] — the theatre, the atrium, the casino, the engine room, the upper deck, the pool deck's well
const LAMPS = [[11, Y6 + 5.5, 0, 14, 18], [40, Y6 + 3.0, 0, 10, 16], [74, Y6 + 3.0, 0, 9, 14], [58, Y6 + 3.0, 0, 6, 10], [24, YE + 3.0, -10, 7, 12], [36, YE + 3.0, -12, 5, 8],
  [40, Y7 + 3.0, 10, 7, 12], [40, Y7 + 3.0, -10, 7, 12], [74, Y7 + 3.0, -5, 7, 12], [57, Y7 + 3.0, 0, 5, 10], [43, YP + 6, 0, 10, 30],
  [-2, YP + 4.2, 0, 11, 17], [-3, YP + 2.2, -13.6, 5, 8], [-2.5, YP + 2.2, 13, 5, 8], [14, YP + 2.2, 0, 6, 14]];   // (the last row: the deck party)
const NIGHT = {
  sky: [[0, '#04060d'], [0.3, '#0a1022'], [0.46, '#162040'], [0.5, '#1d2a46'], [0.52, '#0a1220'], [1, '#05080e']], skyR: 520, moon: [-120, 130, 140],
  fog: [0x0b1220], fogD: [0.0018, 0.0042], sunAt: [32, 0], sunFrom: [-60, 90, 80], shadow: 56, sunCol: 0xcfdcff, sunK: 1.1, hemi: 1.1, hemiSky: 0xb8c8e6, hemiGround: 0x3a4652,
  hillColor: 0x05080d, lamps: LAMPS,
};
const DUSK = {
  sky: [[0, '#1b2350'], [0.28, '#3a3f7a'], [0.42, '#a0628a'], [0.475, '#f09a62'], [0.5, '#ffc98a'], [0.515, '#2a4a5c'], [1, '#0e2230']], skyR: 520, moon: [140, 120, -160],
  fog: [0x3a3c58], fogD: [0.0016, 0.004], sunAt: [32, 0], sunFrom: [-140, 40, 60], shadow: 56, sunCol: 0xffb37a, sunK: 1.1, hemi: 1.1, hemiSky: 0xbab4da, hemiGround: 0x4a5560,
  hillColor: 0x1c1726, lamps: LAMPS,
};
let tod = 'night';
const cvs = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
let seed = 11; const rr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const carpetTex = (base, a, b2) => cvs(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.strokeStyle = i % 2 ? a : b2; g.lineWidth = 3; g.beginPath(); const x = rr() * w, y = rr() * h, r = 10 + rr() * 26; g.arc(x, y, r, 0, 6.283); g.stroke(); } });
const marbleTex = () => cvs(256, 256, (g, w, h) => { g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(120,110,95,${0.12 + rr() * 0.2})`; g.lineWidth = 1 + rr() * 2; g.beginPath(); let x = rr() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (rr() - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); } g.fillStyle = 'rgba(80,70,60,0.35)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); });
const slotTex = () => cvs(256, 256, (g, w, h) => { g.fillStyle = '#16121c'; g.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { const x = 8 + k * 62; const gr = g.createLinearGradient(0, 30, 0, 150); gr.addColorStop(0, '#ff3a7a'); gr.addColorStop(1, '#ffb23a'); g.fillStyle = gr; g.fillRect(x, 20, 52, 40); g.fillStyle = '#f4f4f4'; g.fillRect(x + 4, 76, 44, 64); g.fillStyle = '#111'; g.font = 'bold 18px sans-serif'; g.fillText(['7', 'BAR', '$', '7'][k], x + 12, 116); g.fillStyle = '#2b2a33'; g.fillRect(x, 160, 52, 90); } });
function sign(text, bg = '#16181c', fg = '#f2f2ee', w = 512, h = 96) {
  return cvs(w, h, (g) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = Math.round(h * 0.62); g.font = `bold ${f}px sans-serif`; while (g.measureText(text).width > w * 0.92 && f > 8) { f -= 2; g.font = `bold ${f}px sans-serif`; } g.fillText(text, w / 2, h / 2); });
}
const plane = (root, text, w, h, x, y, z, ry, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: sign(text, o.bg === undefined ? '#16181c' : o.bg, o.fg, o.pw, o.ph), transparent: o.bg === null })); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
// ---------- the helicopter (as in casino-gfx, in this map's frame) ----------
function buildHeli(MATS) {
  const g = new THREE.Group(), box = new THREE.Group(), body = sheen({ color: 0x1b2330 }, 'paint'), stripe = sheen({ color: 0x3a7ad8 }, 'paint'), dark = new THREE.MeshLambertMaterial({ color: 0x0e1014 }), metal = sheen({ color: 0x8a9098 }, 'metal');
  g.add(box);
  const bx = (w, h, d, x, y, z, m = body, to = box) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
  const L = HELI.x1 - HELI.x0, D = HELI.z1 - HELI.z0, dl = HELI.door[0] - (HELI.x0 + HELI.x1) / 2, dr = HELI.door[1] - (HELI.x0 + HELI.x1) / 2;
  bx(L + 0.2, 0.3, D + 0.2, 0, -0.15, 0, dark); bx(L + 0.2, 0.3, D + 0.2, 0, 2.15, 0); bx(0.1, 2, D, -L / 2 - 0.05, 1, 0); bx(0.1, 2, D, L / 2 + 0.05, 1, 0); bx(L, 2, 0.1, 0, 1, -D / 2 - 0.05);
  bx(dl + L / 2, 2, 0.1, (-L / 2 + dl) / 2, 1, D / 2 + 0.05); bx(L / 2 - dr, 2, 0.1, (L / 2 + dr) / 2, 1, D / 2 + 0.05); bx(L + 0.22, 0.14, 0.04, 0, 0.55, D / 2 + 0.12, stripe);
  bx(2.0, 1.9, D, -L / 2 - 1.05, 0.95, 0); bx(1.1, 1.25, D - 0.2, -L / 2 - 2.4, 1.25, 0, MATS.glass); bx(L + 2.2, 0.5, D - 0.2, -1.0, -0.55, 0); bx(3.2, 0.7, 1.6, 0.3, 2.65, 0);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.55, 8, 10), body); boom.rotation.z = -Math.PI / 2; boom.position.set(L / 2 + 4, 1.4, 0); box.add(boom); bx(1.0, 1.7, 0.12, L / 2 + 7.8, 2.2, 0);
  bx(L - 0.6, 0.03, 0.08, 0, 1.86, 0, new THREE.MeshBasicMaterial({ color: 0xff3a2a }), g);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); beacon.position.set(L / 2 + 8.2, 3.1, 0); g.add(beacon);
  for (const z of [-1.25, 1.25]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.6, 8), metal); sk.rotation.z = Math.PI / 2; sk.position.set(-0.4, -1.1, z); box.add(sk); }
  bx(0.08, 0.08, 1.05, 0, 2.06, D / 2 + 0.5, metal, g);
  const rope = ROPES.find(r => r.heli), drop = rope.top + 2.06 - rope.bot - 0.05, rg = new THREE.CylinderGeometry(0.028, 0.028, drop, 6); rg.translate(0, -drop / 2, 0);
  const rp = new THREE.Mesh(rg, sheen({ color: 0x8c7a56 }, 'cloth')); rp.position.set(rope.x - (HELI.x0 + HELI.x1) / 2, 2.06, rope.z - (HELI.z0 + HELI.z1) / 2); g.add(rp);
  const rotor = new THREE.Group(); rotor.position.set(0.3, 3.2, 0); box.add(rotor); for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.05, 0.36), dark); bl.geometry.translate(3.1, 0, 0); bl.rotation.y = k * Math.PI / 2; rotor.add(bl); }
  const tail = new THREE.Group(); tail.position.set(L / 2 + 8.1, 2.4, 0.16); box.add(tail); for (let k = 0; k < 2; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 0.03), dark); bl.rotation.z = k * Math.PI / 2; tail.add(bl); }
  g.position.set((HELI.x0 + HELI.x1) / 2, HELI.y, (HELI.z0 + HELI.z1) / 2);
  return { g, box, rotor, tail, beacon, rope: rp, idle: 0, gone: 0, home: g.position.clone() };
}
// bottles and glasses: the furniture leaves their places here, drawn as two instanced shapes (scenery)
const PROPS = { bottle: [], cup: [] }, bottle = p => PROPS.bottle.push(p), cup = p => PROPS.cup.push(p);
const ff = fn => fn[0] > 0 ? 'X' : fn[0] < 0 ? 'x' : fn[2] > 0 ? 'Z' : 'z';   // the world face letter of a piece's front
const bambooTex = () => cvs(256, 256, (g, w, h) => { for (let i = 0; i < 12; i++) { const x = i * w / 12, gr = g.createLinearGradient(x, 0, x + w / 12, 0); gr.addColorStop(0, '#7d6232'); gr.addColorStop(0.4, '#d9b872'); gr.addColorStop(1, '#6b5228'); g.fillStyle = gr; g.fillRect(x, 0, w / 12, h); g.fillStyle = 'rgba(70,48,18,0.7)'; for (let y = (i * 53) % 90; y < h; y += 90) g.fillRect(x, y, w / 12, 4); } });
const thatchTex = () => cvs(256, 256, (g, w, h) => { g.fillStyle = '#8f7440'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.strokeStyle = ['#c9a860', '#6e5528', '#a98a4c', '#e0c480'][i % 4]; g.lineWidth = 1 + rr(); const x = rr() * w, y = rr() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rr() - 0.5) * 14, y + 24 + rr() * 30); g.stroke(); } });
// the club's bar stools, speakers and DJ stand (models/club/kit), placed on the deck
function placeKit(kitScene) {
  const at = { barstool: [], speaker: [], djstand: [{ x: DJ.x + 0.35, z: DJ.z, ry: DJ.face, s: [1.2, 1, 1] }] };
  for (const [f, x0, z0, x1, z1, h, kind] of FURNITURE) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (kind === 'stool') at.barstool.push({ x, z, ry: x * 5, s: [1, h / 0.71, 1] }); else if (kind === 'tspeaker') at.speaker.push({ x, z, ry: DJ.face, s: [(z1 - z0) / 1.3, h / 1.99, (x1 - x0) / 0.86] }); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  kitScene.traverse(o => { if (!o.isMesh) return; let n = o; while (n.parent && !at[n.name]) n = n.parent; const list = at[n.name]; if (!list || !party) return;
    const mt = o.material; mt.envMap = envMap; mt.userData.env = mt.envMapIntensity = 0.35; if (!pbrMats.includes(mt)) pbrMats.push(mt); if (mt.emissiveMap && !ledMats.includes(mt)) { ledMats.push(mt); mt.userData.em = mt.emissive.clone(); }
    const im = new THREE.InstancedMesh(o.geometry, mt, list.length); im.castShadow = false; im.receiveShadow = true;
    list.forEach((t, i) => { e.set(0, t.ry, 0); q.setFromEuler(e); im.setMatrixAt(i, m4.compose(p.set(t.x, YP, t.z), q, s.set(...t.s))); }); im.computeBoundingSphere(); party.add(im); });
}
const furn = {
  tseats({ P, len, dep, h }) {   // a row of theatre seats (0.55 each): red velvet pan and back on a dark frame
    const n = Math.max(1, Math.round(len / 0.55)), cw = len / n;
    for (let i = 0; i < n; i++) { const a = i * cw + 0.03, c = (i + 1) * cw - 0.03; P('velvet', a, c, 0.08, dep, 0.36, 0.46); P('velvet', a, c, 0, 0.12, 0.46, h); P('frameD', a - 0.02, a + 0.02, 0.05, dep, 0, 0.6); }
  },
  curtain({ P, len, dep, h }) { P('velvet', 0, len, 0, dep, 0, h); P('gold', 0, len, dep, dep + 0.02, h - 0.5, h - 0.4, 'Z'); },
  stagelip({ P, len, dep, h }) { P('stageW', 0, len, 0, dep, 0, h); P('glowW', 0.1, len - 0.1, dep, dep + 0.01, h * 0.3, h * 0.45, 'Z'); },
  genset({ P, len, dep, h }) {   // a generator set: the engine block, the alternator, the exhaust riser, the skid
    P('skid', 0, len, 0, dep, 0, 0.25); P('engineG', 0.2, len * 0.62, 0.3, dep - 0.3, 0.25, h - 0.3); P('engineY', len * 0.64, len - 0.2, 0.4, dep - 0.4, 0.25, h - 0.6);
    P('steelD', len * 0.3, len * 0.36, dep * 0.4, dep * 0.6, h - 0.3, h); for (let u = 0.5; u < len * 0.6; u += 0.5) P('steelD', u, u + 0.06, dep - 0.32, dep - 0.28, 0.6, h - 0.5);
  },
  tank({ P, len, dep, h }) { P('engineG', 0, len, 0, dep, 0, h); P('steelD', 0.1, len - 0.1, 0.1, dep - 0.1, h, h + 0.05); },
  pump({ P, len, dep, h }) { P('skid', 0, len, 0, dep, 0, 0.2); P('engineY', 0.2, len * 0.5, 0.3, dep - 0.3, 0.2, h); P('engineG', len * 0.55, len - 0.2, 0.4, dep - 0.4, 0.2, h * 0.8); },
  sculpture({ P, len, dep, h }) { P('marble', 0, len, 0, dep, 0, 0.6); P('gold', len * 0.3, len * 0.7, dep * 0.3, dep * 0.7, 0.6, h); },
  slots({ P, len, dep, h }) {   // a bank of slot machines back to back: lit screens either side
    P('slotC', 0, len, 0, dep, 0, h); const n = Math.max(1, Math.round(len / 0.8));
    for (let i = 0; i < n; i++) { const a = i * len / n + 0.06, c = (i + 1) * len / n - 0.06; P('slotS', a, c, dep, dep + 0.01, 0.8, h - 0.15, 'Z'); P('slotS', a, c, -0.01, 0, 0.8, h - 0.15, 'z'); }
  },
  gtable({ P, len, dep, h }) { P('frameD', len / 2 - 0.2, len / 2 + 0.2, dep / 2 - 0.2, dep / 2 + 0.2, 0, h - 0.06); P('felt', 0, len, 0, dep, h - 0.06, h); P('frameD', 0, len, 0, dep, h - 0.1, h - 0.06); },
  // ---- the deck party (q314) ----
  dancer() { }, stool() { }, tspeaker() { },   // (the crowd's own, and the club's kits: load)
  djbooth() { },   // (the club kit's DJ stand)
  tikibar({ P, W, len, dep, h, fn }) {   // a bamboo counter under a thatched awning on four poles, bottles and glasses on it
    P('bamboo', 0, len, 0, dep, 0, h - 0.05, 'xXzZ'); P('teak', -0.06, len + 0.06, -0.06, dep + 0.1, h - 0.05, h); P('ledW', 0.05, len - 0.05, dep, dep + 0.008, h - 0.13, h - 0.1, ff(fn));
    for (const u of [0.05, len / 2 - 0.05, len - 0.15]) P('pole', u, u + 0.1, dep - 0.14, dep - 0.04, h, 2.32);
    for (let k = 0; k < 4; k++) P('thatch', -0.35, len + 0.35, dep - 0.9 + k * 0.36, dep - 0.45 + k * 0.36, 2.34 - k * 0.1, 2.42 - k * 0.1);
    for (let u = 0.35; u < len - 0.2; u += 0.62) bottle(W(u, 0.18, h)); for (let u = 0.6; u < len - 0.2; u += 1.15) cup(W(u, dep - 0.2, h)); },
  tikiback({ P, W, len, dep, h, fn }) {   // the back bar: bamboo, three shelves of bottles, a warm strip under each
    P('bamboo', 0, len, 0, 0.06, 0, h, 'xXzZY'); P('teak', 0, len, 0.06, dep, 0, 0.9); for (const y of [1.2, 1.55]) { P('teak', 0.05, len - 0.05, 0.06, dep - 0.2, y, y + 0.03); P('ledW', 0.08, len - 0.08, dep - 0.21, dep - 0.2, y + 0.005, y + 0.025, ff(fn)); }
    for (const y of [0.9, 1.23, 1.58]) for (let u = 0.2; u < len - 0.15; u += 0.24 + rr() * 0.12) bottle(W(u, 0.2, y)); },
  buffet({ P, W, len, dep, h }) {   // a long white cloth, trays of food, a glass guard over the front, a stack of plates
    P('cloth', 0, len, 0, dep, 0.04, h); P('teal', -0.004, len + 0.004, dep, dep + 0.006, h - 0.16, h - 0.1);
    const food = ['fRed', 'fGreen', 'fGold', 'fBrown', 'fPink'];
    for (let i = 0, u = 0.25; u < len - 0.75; u += 0.62, i++) { P('chrome', u, u + 0.52, 0.2, 0.62, h, h + 0.05); for (let k = 0; k < 6; k++) { const a = u + 0.04 + (k % 3) * 0.155, v = 0.24 + Math.floor(k / 3) * 0.18; P(food[(i + (rr() < 0.25 ? 1 : 0)) % 5], a, a + 0.13, v, v + 0.15, h + 0.05, h + 0.08 + rr() * 0.05, 'xXzZY'); } }
    P('glass', 0.1, len - 0.1, 0.72, 0.725, h + 0.18, h + 0.48, 'zZxX'); for (const u of [0.1, len / 2, len - 0.12]) P('chrome', u, u + 0.02, 0.715, 0.735, h, h + 0.48);
    P('cloth', len - 0.4, len - 0.18, 0.25, 0.47, h, h + 0.16); },
  dtable({ P, W, len, dep, h }) {   // a table for four, laid: cloth, a candle, glasses; two chairs either side
    P('cloth', 0.1, len - 0.1, 0.45, dep - 0.45, h - 0.04, h); P('cloth', 0.12, len - 0.12, 0.47, dep - 0.47, h - 0.3, h - 0.04, 'xXzZ'); P('frameD', len / 2 - 0.05, len / 2 + 0.05, dep / 2 - 0.05, dep / 2 + 0.05, 0, h - 0.3);
    P('glowW', len / 2 - 0.025, len / 2 + 0.025, dep / 2 - 0.025, dep / 2 + 0.025, h, h + 0.08); for (const u of [0.45, len - 0.55]) for (const v of [0.6, dep - 0.7]) cup(W(u, v, h));
    for (const u of [0.25, len - 0.7]) for (const s of [0, 1]) { const V = (a, c) => s ? [dep - c, dep - a] : [a, c]; P('teak', u, u + 0.45, ...V(0.05, 0.45), 0.42, 0.47); P('teak', u, u + 0.45, ...V(0.05, 0.1), 0.62, 0.95);
      for (const v of [[0.07, 0.11], [0.38, 0.42]]) for (const du of [0.02, 0.39]) P('teak', u + du, u + du + 0.04, ...V(...v), 0, v[0] < 0.1 ? 0.62 : 0.42, 'xXzZ'); } },
  hightable({ P, W, len, dep, h }) { P('chrome', len / 2 - 0.04, len / 2 + 0.04, dep / 2 - 0.04, dep / 2 + 0.04, 0, h - 0.04); P('teak', 0, len, 0, dep, h - 0.04, h); P('chrome', 0.1, len - 0.1, 0.1, dep - 0.1, 0, 0.03); cup(W(0.2, 0.3, h)); cup(W(0.5, 0.48, h)); },
  artwall({ P, len, dep, h }) { for (let u = 0.4; u < len - 1.5; u += 3.2) P(['art1', 'art2', 'art3'][Math.round(u) % 3], u, u + 1.6, 0, dep, 0.5, h); },
};
export default {
  get env() { return tod === 'dusk' ? DUSK : NIGHT; },
  envs: { night: NIGHT, dusk: DUSK },
  setTod(t) { tod = t === 'dusk' ? 'dusk' : 'night'; },
  // the ship model and the helicopter model load after the scene is up
  load() {
    const ship = new Promise((res) => new ObfLoader().load('models/cruise/cruise.glb', gl => {
      const mats = new Map(); gl.scene.traverse(o => { if (!o.isMesh) return; const m = o.material, k = m.uuid;
        if (!mats.has(k)) { const c = m.color.clone(), glass = m.transparent;
          mats.set(k, glass ? sheen({ color: c, transparent: true, opacity: m.opacity, depthWrite: false, side: THREE.DoubleSide }, 'glass') : sheen({ color: c, side: THREE.DoubleSide }, 'paint')); }
        o.material = mats.get(k); if (o.material.transparent) o.renderOrder = 4; else { o.receiveShadow = true; o.castShadow = true; } o.matrixAutoUpdate = false; o.updateMatrix(); });
      res(gl.scene);
    }, undefined, () => res(null)));
    setVenueMusic('sfx/winery_music.blx', true);   // "Deep House" by dimdel (Pixabay licence)
    deckProps();
    const kit = new Promise(res => new ObfLoader().load('models/club/kit.glb', gl => { placeKit(gl.scene); res(null); }, undefined, () => res(null)));
    return Promise.all([ship, this.loadHeli().catch(() => null), kit, dancers ? dancers.load().then(() => null) : null]).then(list => { const g = new THREE.Group(); for (const o of list) if (o) g.add(o); return g; });
  },
  loadHeli() {
    const h = heli; if (!h) return Promise.resolve(null);
    return new Promise((res, rej) => new GLTFLoader().load('models/heli/huey.glb', gl => {
      const src = gl.scene; src.updateMatrixWorld(true); const s0 = new THREE.Vector3().setFromMatrixScale(src.getObjectByName('Bell_Huey').matrixWorld).x / 0.01;
      src.scale.setScalar(1 / s0); src.updateMatrixWorld(true);
      const K = 1.05, FL = 0.46, CZ = -0.76, DOOR = { x: 0.9, y0: 0.52, y1: 2.3, z0: -2.0, z1: 1.2 };
      const M = new THREE.Matrix4().makeScale(K, K, K).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -FL, -CZ));
      const m = new THREE.Group(), v = new THREE.Vector3(), c = new THREE.Vector3();
      const keep = (o, geo) => { const P = geo.attributes.position, I = geo.index, out = [];
        for (let t = 0; t < I.count; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, I.getX(t + k)).applyMatrix4(o.matrixWorld)); c.multiplyScalar(1 / 3);
          if (!(c.x > DOOR.x && c.y > DOOR.y0 && c.y < DOOR.y1 && c.z > DOOR.z0 && c.z < DOOR.z1)) out.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); }
        geo.setIndex(out); return geo; };
      const part = (o, piv) => { const geo = keep(o, o.geometry.clone()); geo.applyMatrix4(o.matrixWorld); geo.applyMatrix4(M); if (piv) geo.translate(-piv.x, -piv.y, -piv.z);
        const mt = o.material; mt.envMap = envMap; mt.userData.env = mt.envMapIntensity = 0.6; if (!pbrMats.includes(mt)) pbrMats.push(mt); if (mt.transparent) mt.depthWrite = false;
        mt.side = THREE.DoubleSide; const ms = new THREE.Mesh(geo, mt); ms.castShadow = ms.receiveShadow = !mt.transparent; return ms; };
      const pivot = n => new THREE.Vector3().setFromMatrixPosition(src.getObjectByName(n).matrixWorld).applyMatrix4(M);
      const top = pivot('Top_Rotor'), back = pivot('Back_Rotor'), rotor = new THREE.Group(), tail = new THREE.Group(); rotor.position.copy(top); tail.position.copy(back);
      src.traverse(o => { if (!o.isMesh) return; const n = o.parent.name; if (n === 'Top_Rotor') rotor.add(part(o, top)); else if (n === 'Back_Rotor') tail.add(part(o, back)); else m.add(part(o)); });
      m.add(rotor, tail);
      h.rotor = rotor; h.tail = tail; h.tailAx = 'z'; h.box.visible = false; h.beacon.position.set(8.7, 2.9, 0); h.g.add(m);
      res(new THREE.Group());
    }, undefined, rej));
  },
  // (the shading at the walls' tops starts a little under the pool deck: level with it, it showed through as a dark hairline)
  aoDrop: 0.12,
  noshade: { glowW: 1, slotS: 1, sea: 1, ledW: 1, ledP: 1 },
  noCast: ['deckF', 'poolF', 'carpetR', 'carpetB', 'marble', 'oak', 'tileK', 'steelfloor', 'sea', 'chrome', 'ledW', 'ledP', 'fRed', 'fGreen', 'fGold', 'fBrown', 'fPink'],
  tread: 'steelT',
  outer: () => 'hullW',
  inner: w => w.f === 5 ? 'engW' : 'cabinW',
  innerAt: (f, x, z) => f === 5 ? 'engW' : x < 22 && f >= 6 ? 'theatreW' : x >= 68 && f === 6 ? 'casinoW' : 'cabinW',
  door: d => d.exterior ? 'steelT' : 'doorW',
  furn: { ...furn, slot: casinoGfx.furn.slot, bj: casinoGfx.furn.bj, poker: casinoGfx.furn.poker, roulette: casinoGfx.furn.roulette },
  mats(M) {
    casinoGfx.mats(M); for (const k of ['slotscreen', 'slotgold', 'slotbtn']) if (M[k] && !glows.includes(M[k])) glows.push(M[k]);
    if (M.tseatsMade) return; M.tseatsMade = true;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      carpetR: S(carpetTex('#5a0f1c', 'rgba(220,170,80,0.35)', 'rgba(20,0,5,0.35)'), 'cloth'), carpetB: S(carpetTex('#1c2b4f', 'rgba(200,180,120,0.3)', 'rgba(0,0,20,0.35)'), 'cloth'),
      marble: S(marbleTex(), 'polished'), oak: S(tex('#7a5638', 6000, grid(8, 1, 'rgba(40,25,12,0.3)')), 'satin'), tileK: S(tex('#c9cdd0', 2000, grid(4, 4, 'rgba(60,64,68,0.4)')), 'polished'),
      steelfloor: S(tex('#6c7076', 2000, grid(8, 8, 'rgba(20,20,20,0.35)', true, 0.1)), 'metal'), steelT: S(tex('#6c7076', 2000, grid(8, 8, 'rgba(20,20,20,0.35)', true, 0.1)), 'metal'),
      hullW: S(tex('#e9ecee', 300), 'paint'), cabinW: S(tex('#efe7d8', 300, grid(1, 1, 'rgba(0,0,0,0.05)')), 'satin'), theatreW: S(tex('#3a0d16', 600, grid(2, 1, 'rgba(255,200,120,0.12)')), 'cloth'),
      casinoW: S(tex('#241634', 600, grid(4, 1, 'rgba(255,190,90,0.18)')), 'satin'), engW: S(tex('#9aa3a6', 2500, grid(2, 4, 'rgba(0,0,0,0.15)')), 'paint'), doorW: S(tex('#5a3a24', 600), 'satin'),
      velvet: S(tex('#8a1424', 4000), 'cloth'), frameD: sheen({ color: 0x1a1a1e }, 'satin'), gold: sheen({ color: 0xc9a24a }, 'metal'), stageW: S(tex('#2a1d12', 600, grid(8, 1, 'rgba(0,0,0,0.3)')), 'satin'),
      skid: sheen({ color: 0x2c2f33 }, 'metal'), engineG: sheen({ color: 0x3f6b52 }, 'paint'), engineY: sheen({ color: 0xc9a227 }, 'paint'), steelD: sheen({ color: 0x55595e }, 'metal'),
      slotC: sheen({ color: 0x2a2433 }, 'satin'), felt: S(tex('#1d5a32', 3000), 'cloth'), chrome: sheen({ color: 0xc0c5cc }, 'metal'),
      art1: S(tex('#2f5b8a', 300, grid(1, 1, 'rgba(255,255,255,0.4)')), 'satin'), art2: S(tex('#a6542a', 300, grid(2, 1, 'rgba(255,240,200,0.4)')), 'satin'), art3: S(tex('#3f7a4a', 300, grid(1, 2, 'rgba(255,255,255,0.4)')), 'satin'),
      sea: sheen({ color: 0x0a1a28 }, 'water'), lineName: null, deckF: sheen({ color: 0xe7dccd }, 'paint'), poolF: S(tex('#3f9db3', 600, grid(4, 4, 'rgba(255,255,255,0.35)')), 'satin'),
      bamboo: S(bambooTex(), 'satin'), thatch: S(thatchTex(), 'cloth'), teak: S(tex('#8a5a34', 3000, grid(6, 1, 'rgba(40,22,10,0.35)')), 'satin'), pole: sheen({ color: 0xb08a4a }, 'satin'), cloth: S(tex('#f2eee4', 300), 'cloth'), teal: sheen({ color: 0x0b6a72 }, 'cloth'),
      fRed: sheen({ color: 0xb8322a }, 'satin'), fGreen: sheen({ color: 0x5f9a3a }, 'satin'), fGold: sheen({ color: 0xe0a83a }, 'satin'), fBrown: sheen({ color: 0x7a4a26 }, 'satin'), fPink: sheen({ color: 0xe88a72 }, 'satin'),
    });
    const glow = (k, c) => { M[k] = new THREE.MeshBasicMaterial({ color: c }); M[k].userData.c = c; glows.push(M[k]); };
    glow('glowW', 0xfff1d8); M.slotS = new THREE.MeshBasicMaterial({ map: slotTex() }); M.slotS.userData.c = 0xffffff; glows.push(M.slotS);
    glow('ledW', 0xffd9a0); glow('ledP', 0x35d8e0); glow('bulb', 0xffd890);
    seaM = M.sea; MATSREF = M;
  },
  look(night, nvg) {
    if (lit) lit.m.color.set(nvg ? (night ? 0x0c3a12 : 0x9cff9c) : night ? 0x0d0c0a : 0xffffff);
    for (const m of glows) m.color.set(nvg ? (night ? 0x0c3a12 : 0x9cff9c) : night ? 0x0d0c0a : m.userData.c);
  },
  scenery({ b, root, MATS, level }) {
    // the theatre's screen, hung in front of the curtain over the stage: the Pitside trailer, its sound filling the theatre
    addScreen(root, 0.52, Y6 + 3.05, 0, 8, Math.PI / 2, { sound: 18, bezel: 0.06 });
    glows = [MATS.glowW, MATS.ledW, MATS.ledP, MATS.bulb, MATS.slotS, MATS.slotscreen, MATS.slotgold, MATS.slotbtn].filter(Boolean); MATSREF = MATS; seed = 11; PROPS.bottle.length = PROPS.cup.length = 0;
    deckParty(root, MATS);
    const B = (m, x0, x1, y0, y1, z0, z1, f = 'xXyYzZ', s = 0.5) => b(m).box(x0, x1, y0, y1, z0, z1, f, s);
    // the sea, out to the horizon
    b('sea').quad([-900, SEA, 900], [900, SEA, 900], [900, SEA, -900], [-900, SEA, -900], [0, 1, 0], 0.01);
    deckFloor(b);
    // rails: two bars and posts
    for (const w of level.boxes) if (w.kind === 'fence' && w.sub === 'rail') { const hz = w.x1 - w.x0 > w.z1 - w.z0; B('chrome', w.x0, w.x1, w.y1 - 0.05, w.y1, w.z0, w.z1, 'xXYzZ', 1); B('chrome', w.x0, w.x1, w.y0 + 0.5, w.y0 + 0.54, w.z0, w.z1, 'xXYzZ', 1);
      for (let u = hz ? w.x0 : w.z0; u <= (hz ? w.x1 : w.z1); u += 1.5) hz ? B('chrome', u - 0.03, u + 0.03, w.y0, w.y1, w.z0, w.z1, 'xXzZ', 1) : B('chrome', w.x0, w.x1, w.y0, w.y1, u - 0.03, u + 0.03, 'xXzZ', 1); }
    // the line's name along both sides of the hull, aft, and the ship's name at the bow and the stern
    for (const s of [-1, 1]) plane(root, 'DAVY JONES CRUISES', 30, 2.4, 152, 4.0, s * 19.3, s > 0 ? 0 : Math.PI, { bg: null, fg: '#0b4a50', pw: 1024, ph: 96 });
    plane(root, 'LOCKER  ·  NASSAU', 16, 2.0, 181.4, 8.4, 0, Math.PI / 2, { bg: null, fg: '#0b4a50', pw: 1024, ph: 96 });
    // signs inside
    plane(root, 'THEATRE', 2.4, 0.42, 22.12, Y6 + 2.7, 0, Math.PI / 2, { bg: '#3a0d16', fg: '#e8c27a' });
    plane(root, 'CASINO', 2.4, 0.42, 67.88, Y6 + 2.7, 0, -Math.PI / 2, { bg: '#241634', fg: '#ffcf6a' });
    plane(root, 'THE GALLEON BAR', 3.0, 0.4, 54.12, Y6 + 2.75, 0, Math.PI / 2, { bg: null, fg: '#e8c27a', pw: 1024, ph: 96 });
    plane(root, "DAVY'S GRILL", 2.6, 0.4, 67.88, Y7 + 2.7, -1, -Math.PI / 2, { bg: '#1c2b4f', fg: '#e8d7a8' });
    plane(root, 'ENGINE ROOM ▼', 1.6, 0.3, 22.52, Y6 + 2.2, -10, -Math.PI / 2, { bg: '#7a1d1d' });
    plane(root, 'POOL DECK ▲', 1.6, 0.3, 22.52, Y7 + 2.2, -10, -Math.PI / 2, { bg: '#0b4a50' });
    plane(root, 'POOL DECK ▲', 1.6, 0.3, 64.32, Y6 + 2.2, 8.5, -Math.PI / 2, { bg: '#0b4a50' });
    plane(root, 'CREW ONLY', 1.2, 0.26, 14.12, YE + 2.2, -9, Math.PI / 2, { bg: '#7a1d1d' });
    // the helicopter
    heli = buildHeli(MATS); root.add(heli.g);
  },
  dispose() { screensStop(); setVenueMusic(null, false); party = dancers = lit = null; ledMats = []; mix = { g: -1, c: -1 }; },
  tick(dt, { S, head, officers }) {
    screensTick(head); partyTick(dt, head.pos);
    { const m = MATSREF && MATSREF.slotscreen; if (m && m.uniforms) m.uniforms.time.value = performance.now() / 1000; }
    if (heli) { const h = heli; h.rotor.rotation.y += dt * 7; h.tail.rotation[h.tailAx || 'z'] += dt * 30; h.beacon.visible = (performance.now() % 1200) < 150;
      let aboard = head.pos.y > HELI.y + 0.6 && inHeli(head.pos.x, head.pos.z); if (!aboard) for (const o of officers.values()) { const p = o.head.position; if (p.y > HELI.y + 0.4 && inHeli(p.x, p.z)) { aboard = true; break; } }
      if (S.fly) { const o = FLY.at(S.fly.t), u = Math.min(1, S.fly.t / FLY.T); h.idle = 0; h.gone = 0; h.g.visible = true; h.g.position.set(h.home.x + o[0], h.home.y + o[1], h.home.z + o[2]);
        h.g.rotation.set(0, 0, 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.15))); h.rope.scale.y = Math.max(0.001, Math.min(1, (S.fly.t - FLY.T) / FLY.drop)); }
      else if (aboard || S.phase !== 'active') { h.idle = 0; h.gone = 0; h.g.visible = true; h.g.position.copy(h.home); h.g.rotation.set(0, 0, 0); h.rope.scale.y = 1; }
      else if ((h.idle += dt) > 6) { h.gone += dt; const t = h.gone; h.g.position.set(h.home.x - t * t * 0.9, h.home.y + t * 2.2 + t * t * 0.25, h.home.z - t * t * 0.4); h.g.rotation.set(0, Math.min(0.5, t * 0.08), Math.min(0.18, t * 0.05)); h.g.visible = t < 30; }
      if (h.g.visible) setRotor(h.g.localToWorld(v0.set(-0.8, 3.4, 0)), 1); }
  },
};
const v0 = new THREE.Vector3();

// ---------- the pool deck (q324): one flat face from rail to rail, in place of the model's slivers, and a floor under the water ----------
const DECK_HW = x => x < -22.5 ? 16.2 : x < -19.7 ? 16.2 + 1.8 * (x + 22.5) / 2.8 : x < 86 ? 18 : x < 88.8 ? 18 - 1.8 * (x - 86) / 2.8 : 16.2;
// the stair houses have their own floors: the deck stops inside their walls
const HOUSES = [[21.92, -15.28, 24.88, -6.72], [64.12, 3.32, 67.08, 11.68]];
function deckFloor(b) {
  // (8 mm up: over the tops of the hull walls and the slab edge, which end at the deck's height and showed as a dark flickering line; under
  // the furniture's shading at 12 mm)
  const y = YP + 0.008, up = [0, 1, 0], xs = [-25, -22.5, -19.7, ...HOUSES.flatMap(h => [h[0], h[2]]), 86, 88.8, 90], zs = [-16.2, ...HOUSES.flatMap(h => [h[1], h[3]]), 16.2];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], c = xs[i + 1], q = (z0, z1, w0, w1) => b('deckF').quad([a, y, z1], [c, y, w1], [c, y, w0], [a, y, z0], up, 0.5);
    for (let k = 0; k + 1 < zs.length; k++) if (!HOUSES.some(h => a >= h[0] && c <= h[2] && zs[k] >= h[1] && zs[k + 1] <= h[3])) q(zs[k], zs[k + 1], zs[k], zs[k + 1]);
    const wa = DECK_HW(a), wc = DECK_HW(c); if (wa > 16.2 || wc > 16.2) { q(16.2, wa, 16.2, wc); q(-wa, -16.2, -wc, -16.2); }
  }
  // the pools' floors, under the model's water: the long pool, the round one, the four tubs
  const py = YP + 0.02, fan = (cx, cz, P) => { for (let i = 0; i < P.length; i++) { const m = P[i], n = P[(i + 1) % P.length]; b('poolF').quad([cx, py, cz], [m[0], py, m[1]], [n[0], py, n[1]], [n[0], py, n[1]], up, 0.5); } };
  b('poolF').quad([27.4, py, 2.5], [42.2, py, 2.5], [42.2, py, -2.5], [27.4, py, -2.5], up, 0.5);
  const R = [[42.2, 2.5], [39.3, 5.6]]; for (let d = 115; d >= -115; d -= 11.5) R.push([44.7 + 8.8 * Math.cos(d * Math.PI / 180), 8.8 * Math.sin(d * Math.PI / 180)]); R.push([39.3, -5.6], [42.2, -2.5]); fan(44.7, 0, R);
  for (const [cx, r] of [[37.5, 2.4], [51.9, 2.0]]) for (const cz of [-8, 8]) fan(cx, cz, Array.from({ length: 20 }, (_, i) => [cx + r * Math.sin(i * Math.PI / 10), cz + r * Math.cos(i * Math.PI / 10)]));
}
// ---------- the deck party: the lit dance floor, the string lights, the banner, the crowd ----------
const TILES = 14, TCOL = [[0.02, 0.42, 0.46], [0.5, 0.2, 0.02], [0.42, 0.03, 0.2], [0.1, 0.08, 0.36], [0.45, 0.32, 0.04]];
function deckParty(root, MATS) {
  party = new THREE.Group(); party.name = 'deckparty'; root.add(party); const m4 = new THREE.Matrix4(), T = TRELLIS;
  // the floor: a metre a tile, each a colour that changes with the music; a brass edge round it
  const tx = new THREE.DataTexture(new Uint8Array(TILES * TILES * 4).fill(255), TILES, TILES), fw = FLOOR.x1 - FLOOR.x0, fd = FLOOR.z1 - FLOOR.z0, cx = (FLOOR.x0 + FLOOR.x1) / 2, cz = (FLOOR.z0 + FLOOR.z1) / 2;
  tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace; const fm = new THREE.MeshBasicMaterial({ map: tx });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd).rotateX(-Math.PI / 2), fm); fl.position.set(cx, YP + 0.022, cz); party.add(fl); lit = { tx, m: fm, acc: 1, dark: false, step: 0 };
  { const L = [], lg = new THREE.BufferGeometry(), y = YP + 0.024, w = 0.02, qd = (x0, x1, z0, z1) => L.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0);
    for (let i = 0; i <= TILES; i++) { const x = FLOOR.x0 + fw * i / TILES, z = FLOOR.z0 + fd * i / TILES, e = i === 0 || i === TILES ? 0.06 : w; qd(x - e, x + e, FLOOR.z0, FLOOR.z1); qd(FLOOR.x0, FLOOR.x1, z - e, z + e); }
    lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); party.add(new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0x15181c }))); }
  // string lights across the trellis' opening, edge to edge
  const pts = [], wire = []; for (let x = T.x0 + 1.5; x < T.x1; x += 2.9) { let p0 = null; for (let i = 0; i <= 28; i++) { const t = i / 28, z = (T.z0 + 0.15) + (T.z1 - T.z0 - 0.3) * t, y = YP + 4.7 - Math.sin(t * Math.PI) * 0.95; if (p0) wire.push(...p0, x, y, z); p0 = [x, y, z]; if (i % 2 === 1) pts.push([x, y - 0.06, z]); } }
  const inst = party.inst = (geo, mt, list) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mt, list.length); list.forEach((v, i) => im.setMatrixAt(i, m4.makeTranslation(v[0], v[1], v[2]))); im.castShadow = false; im.computeBoundingSphere(); party.add(im); return im; };
  inst(new THREE.IcosahedronGeometry(0.06, 0), MATS.bulb, pts);
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); party.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x1a1a1a })));
  // the party's banner over the DJ, on the sun deck's edge; the bar's and the buffet's signs
  plane(party, 'DECK PARTY  ·  MS LOCKER', 8, 0.7, T.x0 + 0.12, YP + 3.4, 0, Math.PI / 2, { bg: '#0b4a50', fg: '#ffe2a0', pw: 1024, ph: 90 });
  plane(party, 'THE KRAKEN  ·  TIKI BAR', 3.4, 0.3, -3, YP + 2.06, -12.6, 0, { bg: '#3a2412', fg: '#ffcf7a', pw: 1024, ph: 90 });
  plane(party, 'MIDNIGHT BUFFET', 3.0, 0.34, -2.5, YP + 2.2, 15.0, Math.PI, { bg: '#0b4a50', fg: '#ffe2a0', pw: 1024, ph: 116 });
  dancers = makeDancers(party, { dancers: DANCERS, dj: DJ, djY: YP + 0.47, H, sphere: new THREE.Sphere(new THREE.Vector3(-2.5, YP + 1, 0), 16.5) });
}
// bottles and glasses, once the furniture has said where
function deckProps() {
  if (!party) return; const inst = party.inst;
  const bg = new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.036, 0.17], [0.014, 0.22], [0.014, 0.29], [0, 0.29]].map(v => new THREE.Vector2(...v)), 7), bi = inst(bg, sheen({ color: 0xffffff }, 'glass'), PROPS.bottle), BC = [0x2f6b3a, 0x7a4a1a, 0xc9d8dc, 0x9a2a2a, 0x2a5a8a, 0xd8a040].map(c => new THREE.Color(c));
  if (bi) for (let i = 0; i < PROPS.bottle.length; i++) bi.setColorAt(i, BC[(i * 7 + (i >> 2)) % BC.length]);
  inst(new THREE.CylinderGeometry(0.032, 0.024, 0.13, 7).translate(0, 0.065, 0), sheen({ color: 0xffb060 }, 'glass'), PROPS.cup); PROPS.bottle.length = PROPS.cup.length = 0;
}
function partyTick(dt, p) {
  if (!party) return; const on = p.y > YP + 0.1; party.visible = on;   // below deck: none of it drawn
  // the music: loud by the decks, fading along the deck, a thump through the deck into the rooms right below it, next to nothing deeper
  const d = Math.hypot(p.x - DJ.x, p.z - DJ.z); let g, c;
  if (on) { g = Math.max(0.12, 0.85 - d * 0.0125) * (p.y > YP + 6 ? 0.6 : 1); c = d < 34 ? 16000 : Math.max(2600, 16000 - (d - 34) * 500); } else if (p.y > Y7) { g = Math.max(0.03, 0.2 - d * 0.0025); c = 260; } else { g = p.y > Y6 ? Math.max(0.015, 0.1 - d * 0.0015) : 0; c = 180; }
  if (Math.abs(g - mix.g) > 0.01 || Math.abs(c - mix.c) > 5) { mix = { g, c }; setVenueMix(g, c); }
  if (!on) return;
  const lv = venueLevel(); for (const m of ledMats) m.emissive.copy(m.userData.em).multiplyScalar(0.6 + lv * 0.8);
  if (lit && (lit.acc += dt) > 0.48) { lit.acc = 0; lit.step++; const D = lit.tx.image.data, s = lit.step;
    for (let j = 0; j < TILES; j++) for (let i = 0; i < TILES; i++) { const h = Math.sin(i * 12.9898 + j * 78.233 + s * 37.7) * 43758.5453, r = h - Math.floor(h), C = TCOL[(i + j * 2 + s) % 5], k = (r < 0.3 ? 1.25 : 0.4) * 255, o = (j * TILES + i) * 4; D[o] = Math.min(255, C[0] * k); D[o + 1] = Math.min(255, C[1] * k); D[o + 2] = Math.min(255, C[2] * k); D[o + 3] = 255; }
    lit.tx.needsUpdate = true; }
  if (dancers) dancers.tick(dt, p);
}

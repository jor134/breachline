// Bank scenery: the banking hall itself is the model ("The Bank Hall" by Veterock, CC BY 4.0, prepared by tools/bank_kit.py: its
// own textures, the parts that lost theirs re-dressed); this builds the rest: the street along the front with its pavements and a
// crossing, the porch floor under the entrance landing and the stone piers along it, the side and back alleys, the neighbouring
// blocks, the wings' sandstone outsides and roofs, the city beyond. The vault is its own model ("Heist - MC Union Bank" by
// SoftGrooveDesign, CC BY 4.0); the city round it is "Street City 7 for games" (dasy444). Two looks: day, night.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { gfxMode } from '../store/gfxmode.js';
import { chunkAll } from '../chunk.js';
import { skylineMat, tower } from './skyline.js';
import { H, PORCH, BACK, BLOCKS } from '../core/maps/bank.js';

let tod = 'day', glowMats = [], signs = [];
// lamps: [x, y, z, intensity, range]: the hall's chandeliers down the middle, the porch, the wings, the basement
const LAMPS = [[20, 9, 20, 16, 30], [20, 9, 45, 16, 30], [20, 9, 68, 14, 28], [20, 2.9, 3, 6, 12], [20, 3.0, -5, 6, 12], [20, 6.6, -1, 6, 12], [31, 6.6, -6, 6, 12],
  [20, -0.7, -3, 5, 12], [25, -0.7, -12, 5, 10]];
const DAY = {
  sky: [[0, '#4a7fc4'], [0.3, '#8db6e2'], [0.45, '#c4d6ea'], [0.5, '#cdd8e4'], [1, '#cdd8e4']], skyR: 420, moon: [160, 140, -40],
  fog: [0xcdd8e4], fogD: [0.0035, 0.007], sunAt: [20, 40], sunFrom: [50, 90, -40], shadow: 70, sunCol: 0xfff1d8, sunK: 1.5, hemi: 1.4, hemiSky: 0xdde8f6, hemiGround: 0x8a8274,
  hillColor: 0x8995a3, lamps: LAMPS,
};
const NIGHT = {
  sky: [[0, '#05070f'], [0.3, '#0e1328'], [0.45, '#1e2442'], [0.5, '#262a40'], [1, '#262a40']], skyR: 420, moon: [-140, 130, 90],
  fog: [0x1a1d2c], fogD: [0.004, 0.009], sunAt: [20, 40], sunFrom: [-40, 70, 60], shadow: 70, sunCol: 0xd8e2ff, sunK: 1.2, hemi: 1.0, hemiSky: 0x8a94c0, hemiGround: 0x3a3a46,
  hillColor: 0x0b0c18, lamps: LAMPS,
};
function sign(text, bg, fg, w = 1024, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; let s = h * 0.6; g.font = 'bold ' + Math.round(s) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  while (g.measureText(text).width > w * 0.92 && s > 10) { s -= 2; g.font = 'bold ' + Math.round(s) + 'px serif'; }
  g.fillText(text, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t }); signs.push(m); return m;
}

// The buildings hard against the bank (BLOCKS): solid masses faced with the city kit's tower facade (its 'Material.011', one
// face 9.2 m wide by 27 m tall), floors repeating up from the street; flat roofs.
function neighbours(city) {
  let fac = null; city.traverse(o => { if (o.isMesh && o.material.name === 'Material.011') fac = o.material; });
  const tex = fac && fac.map ? fac.map : null;
  const mat = new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x8f8676 }), roof = new THREE.MeshLambertMaterial({ color: 0x4a4744 });
  const P = [], N = [], U = [], R = [], RN = [];
  const quad = (a, b, c, d, n, uv) => { for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) { P.push(...v); N.push(...n); U.push(...t); } };
  const V = h => 0.88 - Math.min(h, 27) / 27 * 0.88;   // the facade texture runs from the street (v 0.88) to the top (v 0)
  for (const [x0, x1, z0, z1, h] of BLOCKS) {
    const wall = (ax, az, bx, bz, n) => { const w = Math.hypot(bx - ax, bz - az) / 9.2; quad([ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az], n, [[0, V(0)], [w, V(0)], [w, V(h)], [0, V(h)]]); };
    wall(x0, z1, x1, z1, [0, 0, 1]); wall(x1, z0, x0, z0, [0, 0, -1]); wall(x0, z0, x0, z1, [-1, 0, 0]); wall(x1, z1, x1, z0, [1, 0, 0]);
    for (const v of [[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z1], [x1, h, z0], [x0, h, z0]]) { R.push(...v); RN.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const gr = new THREE.BufferGeometry(); gr.setAttribute('position', new THREE.Float32BufferAttribute(R, 3)); gr.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3));
  const grp = new THREE.Group(); for (const [geo, m] of [[g, mat], [gr, roof]]) { const me = new THREE.Mesh(geo, m); me.receiveShadow = true; me.matrixAutoUpdate = false; grp.add(me); }
  return grp;
}

// The city round the bank ("Street City 7 for games", dasy444, Sketchfab Standard: shipped obfuscated, tools/prop_kit.py): the
// kit's block of shops, tenements and towers round a bending street, set down beyond the street, the alleys and the back, its
// copies merged by material (a handful of draws in all). [x, z, turn]: the block is 73 m across (x) by 117 m (z) before turning.
const CITY = [[23, 149.8, Math.PI / 2], [-60.5, 37, 0], [100.5, 37, Math.PI], [23, -78.5, -Math.PI / 2]];   // across the street (north), and beyond the neighbours west, east, behind
function cityBlocks(scene) {
  scene.updateMatrixWorld(true); const by = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  scene.traverse(o => { if (!o.isMesh) return;
    for (const [x, z, a] of CITY) {
      m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, a), new THREE.Vector3(1, 1, 1)).multiply(o.matrixWorld);
      const src = o.geometry, g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) { const at = src.attributes[k]; if (!at) continue; const n = at.itemSize, f = new Float32Array(at.count * n);
        for (let i = 0; i < at.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = at.getComponent(i, c);
        g.setAttribute(k, new THREE.BufferAttribute(f, n)); }
      g.setIndex(Array.from(src.index.array)); g.applyMatrix4(m4);
      if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); } });
  const grp = new THREE.Group();
  for (const [mat, list] of by) { const geo = mergeGeometries(list); if (!geo) continue; mat.envMap = envMap; mat.userData.env = mat.envMapIntensity = 0.25; if (!pbrMats.includes(mat)) pbrMats.push(mat);
    const me = new THREE.Mesh(geo, mat); if (mat.isMeshStandardMaterial) { me.userData.full = mat; me.userData.cheap = cheapOf(mat); if (gfxMode() !== 'quality') me.material = me.userData.cheap; }
    me.receiveShadow = false; me.castShadow = false; me.matrixAutoUpdate = false; grp.add(me); }
  return grp;
}

const cheapMats = new Map();
function cheapOf(m) {
  if (cheapMats.has(m)) return cheapMats.get(m);
  const c = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite, vertexColors: m.vertexColors });
  c.name = m.name; cheapMats.set(m, c); return c;
}

// ---- The bank's outer skin (the hall model is its inside only: from the street you saw the backs of its walls). ----
// A Beaux-Arts front on the street: a rusticated ground storey, a giant order of pilasters with tall windows between them, an
// entablature and an attic; in the middle a frontispiece standing out round the model's arched window and the revolving door, with
// engaged columns, an archivolt and keystone, and a taller attic. Behind it a flat lead roof over the hall's vault and plain stone
// walls closing the hall's sides and back above the neighbours. Front faces only where nothing is ever seen from behind.
// Heights (m): plinth to 0.625, rustication to 5.625 (its courses line up with the ashlar texture), belt to 6.1, order 6.1..23.6,
// architrave 24.4, frieze 25.4, cornice 26.45, attic 31 (31.5 coping), the frontispiece's attic 32.4 (32.9).
export const FC = { FZ: 73.5, BZ: 76.4, X0: 0.2, X1: 40.2, B0: 12.05, B1: 28.25, CX: 20.15 };
function facade(b) {
  const { FZ, BZ, X0, X1, B0, B1, CX } = FC;
  const A = (...a) => b('bkAshlar').box(...a, 0.8), T = (...a) => b('bkTrim').box(...a, 0.8), W = (...a) => b('bkWin').box(...a, 0.5), J = (...a) => b('bkJoint').box(...a, 0.8);
  const DOOR = [17.45, 22.85, 4.8], WIN = { x0: 14.45, x1: 25.85, sill: 9.4, spring: 17.0, r: 5.7 };
  const PL = 0.625, RT = 5.625, BELT = 6.1, CAP0 = 22.8, CAP1 = 23.6, ARC = 24.4, FRZ = 25.4, CORN = 26.45, ATT = 31.0, BATT = 32.4;
  // spans of x along a face, the door's opening left out where it applies
  const spans = (x0, x1, cut) => cut ? [[x0, cut[0]], [cut[1], x1]] : [[x0, x1]];
  // the ground storey, plinth and belt along a face at z; e: which ends get a face; door: its opening
  const storey = (x0, x1, z, e, door) => {
    for (const [a, c] of spans(x0, x1, door)) {
      T(a, c, 0, PL, z, z + 0.4, 'YZ' + e);
      // the courses stand proud of a dark joint behind them; their undersides are in that shade too
      for (let y = PL; y < RT - 0.01; y += PL) { A(a, c, y + 0.035, y + PL - 0.035, z, z + 0.26, 'Z' + e); J(a, c, y + 0.035, y + PL - 0.035, z, z + 0.26, 'y'); }
      J(a, c, PL, RT, z - 0.05, z, 'Z');
    }
    T(x0, x1, RT, BELT, z, z + 0.4, 'yYZ' + e); T(x0, x1, BELT - 0.12, BELT, z + 0.4, z + 0.5, 'yYZ' + e);
  };
  // the entablature along a face: architrave, frieze, and a cornice stepping out to 1 m
  const entab = (x0, x1, z, e) => {
    T(x0, x1, CAP1, ARC, z, z + 0.32, 'yZ' + e); T(x0, x1, ARC, FRZ, z, z + 0.2, 'Z' + e); T(x0, x1, FRZ, FRZ + 0.3, z, z + 0.45, 'yZ' + e);
    T(x0, x1, FRZ + 0.3, CORN - 0.25, z, z + 0.95, 'yZ' + e); T(x0, x1, CORN - 0.25, CORN, z, z + 1.05, 'yYZ' + e);
  };
  // a pilaster centred on x, 1.1 m wide, from the belt to the architrave, standing p out from z
  const pilaster = (x, z, p = 0.28) => {
    const h = 0.55; T(x - h - 0.12, x + h + 0.12, BELT, BELT + 0.5, z, z + p + 0.1, 'xXYZ'); T(x - h, x + h, BELT + 0.5, CAP0, z, z + p, 'xXZ');
    T(x - h - 0.06, x + h + 0.06, CAP0, CAP0 + 0.3, z, z + p + 0.06, 'xXZ'); T(x - h - 0.2, x + h + 0.2, CAP1 - 0.4, CAP1, z, z + p + 0.16, 'xXyZ');
  };
  // a tall window: dark glazing, an architrave round it, a sill, a hood over the lower one, a mullion and a transom
  const window = (cx, y0, y1, z, hood) => {
    const w = 1.05; W(cx - w, cx + w, y0, y1, z, z + 0.02, 'Z');
    T(cx - w - 0.22, cx - w, y0, y1, z, z + 0.12, 'xXZ'); T(cx + w, cx + w + 0.22, y0, y1, z, z + 0.12, 'xXZ'); T(cx - w - 0.22, cx + w + 0.22, y1, y1 + 0.22, z, z + 0.12, 'xXYZ');
    T(cx - w - 0.3, cx + w + 0.3, y0 - 0.25, y0, z, z + 0.22, 'xXyYZ');
    if (hood) { T(cx - w - 0.4, cx + w + 0.4, y1 + 0.22, y1 + 0.42, z, z + 0.3, 'xXyZ'); T(cx - w - 0.5, cx + w + 0.5, y1 + 0.42, y1 + 0.58, z, z + 0.4, 'xXyYZ'); }
    T(cx - 0.05, cx + 0.05, y0, y1, z + 0.02, z + 0.07, 'xXZ'); const t = y0 + (y1 - y0) * 0.68; T(cx - w, cx + w, t - 0.05, t + 0.05, z + 0.02, z + 0.07, 'yYZ');
  };
  // ---- the two wings of the front, either side of the frontispiece ----
  for (const [x0, x1, e, pil, win] of [[X0, B0, 'x', [0.85, 6.1, 11.2], [3.475, 8.65]], [B1, X1, 'X', [29.1, 34.2, 39.45], [31.65, 36.825]]]) {
    storey(x0, x1, FZ, e);
    A(x0, x1, BELT, ATT, FZ - 0.05, FZ, 'Z');
    for (const x of pil) pilaster(x, FZ);
    for (const x of win) { window(x, 8.2, 13.6, FZ, true); window(x, 16.0, 20.6, FZ, false); }
    entab(x0, x1, FZ, e);
    // the attic: dies over the pilasters, sunk panels between them, a coping
    for (const x of pil) T(x - 0.6, x + 0.6, CORN, ATT, FZ, FZ + 0.22, 'xXZ');
    for (const x of win) { T(x - 1.6, x + 1.6, 27.4, 27.55, FZ, FZ + 0.1, 'yYZ'); T(x - 1.6, x + 1.6, 30.0, 30.15, FZ, FZ + 0.1, 'yYZ'); T(x - 1.6, x - 1.45, 27.4, 30.15, FZ, FZ + 0.1, 'xXZ'); T(x + 1.45, x + 1.6, 27.4, 30.15, FZ, FZ + 0.1, 'xXZ'); }
    T(x0, x1, ATT, ATT + 0.5, FZ - 0.4, FZ + 0.32, 'yYZ' + e);
  }
  // the wings' ends above the neighbours (west 24 m, east 28 m tall): the wall turns back a few metres
  b('bkBack').box(X0, X0 + 0.05, 23.9, ATT + 0.5, FZ - 4, FZ, 'x', 0.8); b('bkBack').box(X1 - 0.05, X1, 27.9, ATT + 0.5, FZ - 4, FZ, 'X', 0.8);
  // ---- the frontispiece: its returns, then its face round the door and the arched window ----
  A(B0, B1, 0, BATT, FZ, BZ, 'xX');
  storey(B0, B1, BZ, 'xX', [DOOR[0], DOOR[1]]);
  { const { x0, x1, sill, spring, r } = WIN, top = CAP1;
    A(B0, B1, BELT, sill, BZ - 0.05, BZ, 'Z'); A(B0, x0, sill, top, BZ - 0.05, BZ, 'Z'); A(x1, B1, sill, top, BZ - 0.05, BZ, 'Z');
    // the spandrels over the arch, strip by strip
    const n = 24;
    for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n, ya = spring + Math.sqrt(Math.max(0, r * r - (a - CX) ** 2)), yc = spring + Math.sqrt(Math.max(0, r * r - (c - CX) ** 2));
      b('bkAshlar').quad([a, ya, BZ], [c, yc, BZ], [c, top, BZ], [a, top, BZ], [0, 0, 1], 0.8); }
    // the window's reveal back to its glass (z 76.0), its sill, the archivolt round the arch and the keystone
    const gz = 76.0, m = 20;
    T(x0 - 0.05, x0, sill, spring, gz, BZ, 'X'); T(x1, x1 + 0.05, sill, spring, gz, BZ, 'x'); T(x0 - 0.3, x1 + 0.3, sill - 0.3, sill, gz, BZ + 0.3, 'yYZ');
    for (let i = 0; i < m; i++) { const a = Math.PI * i / m, c = Math.PI * (i + 1) / m, P = (t, rr, z) => [CX + Math.cos(t) * rr, spring + Math.sin(t) * rr, z];
      b('bkTrim').quad(P(a, r, gz), P(c, r, gz), P(c, r, BZ), P(a, r, BZ), [-Math.cos((a + c) / 2), -Math.sin((a + c) / 2), 0], 0.8);
      b('bkTrim').quad(P(a, r, BZ + 0.18), P(c, r, BZ + 0.18), P(c, r + 0.6, BZ + 0.18), P(a, r + 0.6, BZ + 0.18), [0, 0, 1], 0.8);
      b('bkTrim').quad(P(a, r + 0.6, BZ), P(c, r + 0.6, BZ), P(c, r + 0.6, BZ + 0.18), P(a, r + 0.6, BZ + 0.18), [Math.cos((a + c) / 2), Math.sin((a + c) / 2), 0], 0.8);
      b('bkTrim').quad(P(a, r, BZ), P(c, r, BZ), P(c, r, BZ + 0.18), P(a, r, BZ + 0.18), [-Math.cos((a + c) / 2), -Math.sin((a + c) / 2), 0], 0.8); }
    T(x0 - 0.6, x0 + 0.05, spring - 0.3, spring, BZ, BZ + 0.24, 'xXyYZ'); T(x1 - 0.05, x1 + 0.6, spring - 0.3, spring, BZ, BZ + 0.24, 'xXyYZ');
    T(CX - 0.42, CX + 0.42, spring + r - 0.3, top, BZ, BZ + 0.32, 'xXyZ');
  }
  // the door's surround and its keystone
  { const [d0, d1, dt] = DOOR; T(d0 - 0.4, d0, 0, dt + 0.4, BZ, BZ + 0.36, 'xXZ'); T(d1, d1 + 0.4, 0, dt + 0.4, BZ, BZ + 0.36, 'xXZ'); T(d0, d1, dt, dt + 0.4, BZ, BZ + 0.36, 'yZ'); T(CX - 0.35, CX + 0.35, dt - 0.1, dt + 0.75, BZ + 0.36, BZ + 0.5, 'xXyYZ');
    A(d0, d1, dt + 0.4, RT, BZ - 0.05, BZ, 'Z'); }
  // engaged columns either side of the arch: bases, shafts (the front of a round), capitals
  for (const x of [13.1, 27.2]) {
    const zc = BZ + 0.2, R = 0.65, n = 12, a0 = -0.35, a1 = Math.PI + 0.35;
    T(x - 0.85, x + 0.85, BELT, BELT + 0.4, BZ, zc + 0.85, 'xXYZ');
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, c = a0 + (a1 - a0) * (i + 1) / n, P = (t, y, rr) => [x + Math.cos(t) * rr, y, zc + Math.sin(t) * rr];
      const N = [Math.cos((a + c) / 2), 0, Math.sin((a + c) / 2)];
      b('bkTrim').quad(P(a, BELT + 0.4, R + 0.12), P(c, BELT + 0.4, R + 0.12), P(c, BELT + 0.7, R + 0.12), P(a, BELT + 0.7, R + 0.12), N, 0.8);
      b('bkTrim').quad(P(a, BELT + 0.7, R), P(c, BELT + 0.7, R), P(c, CAP0, R), P(a, CAP0, R), N, 0.8);
      b('bkTrim').quad(P(a, CAP0, R + 0.08), P(c, CAP0, R + 0.08), P(c, CAP0 + 0.35, R + 0.08), P(a, CAP0 + 0.35, R + 0.08), N, 0.8); }
    T(x - 0.95, x + 0.95, CAP1 - 0.45, CAP1, BZ, zc + 0.95, 'xXyZ');
  }
  entab(B0 - 0.3, B1 + 0.3, BZ, 'xX');
  // the frontispiece's attic: a raised panel for the name, a coping
  A(B0, B1, CORN, BATT, BZ - 0.05, BZ, 'Z');
  T(B0 + 1.2, B1 - 1.2, 27.6, 27.8, BZ, BZ + 0.14, 'yYZ'); T(B0 + 1.2, B1 - 1.2, 31.2, 31.4, BZ, BZ + 0.14, 'yYZ'); T(B0 + 1.2, B0 + 1.4, 27.6, 31.4, BZ, BZ + 0.14, 'xXZ'); T(B1 - 1.4, B1 - 1.2, 27.6, 31.4, BZ, BZ + 0.14, 'xXZ');
  T(B0 - 0.2, B1 + 0.2, BATT, BATT + 0.5, FZ - 0.4, BZ + 0.35, 'xXyYZ');
  // ---- the roof over the vault (the model's tops reach 30.6 m) and its side and back walls, down to behind the neighbours ----
  b('bkRoof').box(5.0, 35.3, 30.85, 30.95, 1.0, FZ - 0.3, 'Y', 0.25);
  b('bkBack').box(5.0, 5.05, 20.0, 30.95, 1.0, FZ - 0.3, 'x', 0.8); b('bkBack').box(35.25, 35.3, 20.0, 30.95, 1.0, FZ - 0.3, 'X', 0.8);
  b('bkBack').box(5.0, 35.3, 8.6, 30.95, 1.0, 1.05, 'z', 0.8);
  b('bkTrim').box(4.8, 5.4, 30.95, 31.4, 0.8, FZ - 0.3, 'xXYz', 0.8); b('bkTrim').box(34.9, 35.5, 30.95, 31.4, 0.8, FZ - 0.3, 'xXYz', 0.8); b('bkTrim').box(5.4, 34.9, 30.95, 31.4, 0.8, 1.4, 'yYzZ', 0.8);
}

export default {
  merge: 'byName',   // its loaded models are all still: small pieces sharing a material merged (merge.js, game.js); the hall's three files share materials by name
  wellRails: true,   // guard rails round the back wing's stair wells (gfx.js)
  get env() { return tod === 'night' ? NIGHT : DAY; },
  envs: { day: DAY, night: NIGHT },
  setTod(t) { tod = t === 'night' ? 'night' : 'day'; },
  load() {
    const get = url => new Promise(res => new ObfLoader().load(url, g => res(g.scene), undefined, () => res(null)));
    return Promise.all(['models/bank/hall0.glb', 'models/bank/hall1.glb', 'models/bank/hall2.glb', 'models/bank/vault.glb', 'models/bank/city.glb'].map(get)).then(([h0, h1, h2, vault, city]) => {
      glowMats = []; const root = new THREE.Group();
      const dress = o => { if (!o.isMesh) return; const m = o.material;
        m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m);
        if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
        if ((m.emissive && m.emissive.getHex()) || m.emissiveMap) glowMats.push(m);
        o.receiveShadow = true; o.castShadow = false; o.matrixAutoUpdate = false; o.updateMatrix();
        // PERFORMANCE graphics: the same textures and colours under plain diffuse lighting (no glossy highlights or reflections),
        // far cheaper per pixel on the headset; QUALITY puts the full material back (store/gfxmode.js swaps them)
        if (m.isMeshStandardMaterial) { const c = cheapOf(m); o.userData.full = m; o.userData.cheap = c; if (gfxMode() !== 'quality') o.material = c; if (c.emissiveMap || c.emissive.getHex()) glowMats.push(c); } };
      for (const g of [h0, h1, h2, vault]) if (g) { g.traverse(dress); root.add(g); }
      if (city) { root.add(cityBlocks(city)); root.add(neighbours(city)); }
      // test: ?chunk=1 cuts the big model pieces into 20 m blocks so the ones out of view are skipped
      // (measured: about 40% fewer triangles drawn in the back wing and basement, about 5% in the hall, but about 60 more draws)
      if (typeof location !== 'undefined' && /[?&]chunk=1/.test(location.search)) { chunkAll(root, 20, 3000, 20000); console.log('[BL] bank model cut into blocks'); }
      return root;
    });
  },
  noshade: { roadline: 1, star: 1 }, noCast: ['asphalt', 'pavement', 'roadline', 'porchFloor', 'alley', 'roofB', 'bkRoof', 'bkBack', 'bkJoint'],
  tread: 'marble',
  outer: () => 'sandstone',
  inner: w => w.f < 0 ? 'vaultwall' : 'plaster',
  door: d => d.glass ? 'glassdoor' : d.exterior || d.f < 0 ? 'steel' : 'door',   // the front's glass doors   // the basement's doors are steel (the vault's behind its round door)
  mats(M) {
    if (M.sandstone) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      asphalt: S(tex('#3b3d40', 9000), 'matte'), pavement: S(tex('#b9b4aa', 3000, grid(2, 2, 'rgba(70,66,58,0.35)')), 'satin'), roadline: sheen({ color: 0xeeeeea }, 'matte'),
      alley: S(tex('#8e8a82', 4000, grid(1, 1, 'rgba(50,48,44,0.3)')), 'matte'), porchFloor: S(tex('#dcd8cf', 1200, grid(1, 1, 'rgba(90,86,78,0.35)')), 'satin'),
      sandstone: S(tex('#c49a6c', 1600, grid(1, 3, 'rgba(110,78,48,0.35)', true)), 'satin'), pierStone: S(tex('#d8cdb8', 900, grid(1, 4, 'rgba(120,110,90,0.3)')), 'satin'),
      roofB: S(tex('#5d5f62', 2000), 'matte'), bldgDay: S(tex('#a79c8c', 1200, grid(4, 8, 'rgba(40,46,58,0.55)')), 'satin'), bldgDark: S(tex('#6f747a', 1200, grid(4, 8, 'rgba(20,24,30,0.6)')), 'satin'),
      glassdoor: sheen({ color: 0x2f3e52, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }, 'glass'),
      epoxy: S(tex('#8c9196', 1500, grid(1, 1, 'rgba(0,0,0,0.06)')), 'satin'), vaultwall: S(tex('#9aa0a4', 800, grid(2, 2, 'rgba(40,44,48,0.3)')), 'metal'),
      vaultsteel: sheen({ color: 0xb7bcc2 }, 'metal'), bronze: sheen({ color: 0x8a6232 }, 'metal'),
      bkAshlar: S(tex('#d8cdb6', 2600, grid(1, 2, 'rgba(105,94,74,0.32)', true, 0.05)), 'satin'), bkTrim: S(tex('#e3dac7', 1400), 'satin'),
      bkWin: sheen({ color: 0x1c252e }, 'satin'), bkRoof: S(tex('#646b70', 1800, grid(6, 1, 'rgba(30,34,38,0.45)')), 'matte'),
      bkJoint: S(tex('#6f675a', 600), 'matte'),
      bkBack: S(tex('#cfc4ad', 2600, grid(1, 2, 'rgba(105,94,74,0.3)', true, 0.05)), 'matte'),
    });
    M.star = new THREE.MeshBasicMaterial({ color: 0xfff1d0, fog: false });
  },
  look(night, nvg) {
    for (const m of glowMats) m.emissiveIntensity = night ? 0.15 : 1;
    for (const m of signs) m.color.set(night ? 0x404040 : nvg ? 0x8cff9c : 0xffffff);
  },
  scenery({ b, root, hills, hillM }) {
    signs = [];
    const flat = (m, x0, x1, z0, z1, y = 0, s = 0.2) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    // ---- the street along the front, its pavements and a crossing; alleys round the sides and the back ----
    // the street runs along the north end, past the revolving door (the vestibule stands out to z 77.7; the facade beside it is at 73.4)
    flat('asphalt', -400, 460, 82.3, 460, -0.01, 0.06); flat('pavement', -24, 16.5, 73.5, 82.3, 0.002, 0.25); flat('pavement', 23.5, 70, 73.5, 82.3, 0.002, 0.25); flat('pavement', 16.5, 23.5, 77.8, 82.3, 0.002, 0.25);
    for (let x = -20; x < 68; x += 6) flat('roadline', x, x + 3, 89.15, 89.45, 0.004);
    for (let x = 16; x < 25; x += 1.2) flat('roadline', x, x + 0.6, 82.7, 87.8, 0.005);
    // the alley round the bank (not over the back wing, whose rooms have their own floors and the stair well down to the basement)
    flat('alley', -24, 70, -31, BACK.z0, -0.005, 0.12); flat('alley', -24, 70, BACK.z1, 73.5, -0.005, 0.12); flat('alley', -24, BACK.x0, BACK.z0, BACK.z1, -0.005, 0.12); flat('alley', BACK.x1, 70, BACK.z0, BACK.z1, -0.005, 0.12);
    flat('asphalt', -400, -24, -400, 82.3, -0.01, 0.06); flat('asphalt', 70, 460, -400, 82.3, -0.01, 0.06); flat('asphalt', -24, 70, -400, -31, -0.01, 0.06);   // under the city blocks round it
    // under the landing: the hall's floor there (the model has none) and on between the two flights into the hall
    flat('porchFloor', PORCH.x0, PORCH.x1, 1.3, PORCH.z1, 0.003, 0.5); flat('porchFloor', 16.2, 23.8, PORCH.z1, 12.0, 0.003, 0.5);
    // the bank's name over the revolving door
    // (on the stone frontispiece now, between the door and the arched window)
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.55), sign("MERCHANTS' EXCHANGE BANK", '#c9b48a', '#2a1d10')); m.position.set(FC.CX, 7.75, FC.BZ + 0.03); root.add(m); }
    // ---- the outer skin: the model is the hall's inside only; its stone front, roof and upper walls are built here ----
    facade(b);
    // ---- the wings: sandstone outsides (the engine's walls), flat roofs ----
    for (const W of [BACK]) { const z1 = W.z1;   // the back wing: two floors, its roof up to the facade over the landing
      b('roofB').box(W.x0 - 0.15, W.x1 + 0.15, 2 * H, 2 * H + 0.25, W.z0 - 0.15, z1 - 0.05, 'xXYzZ', 0.2); b('sandstone').box(W.x0 - 0.2, W.x1 + 0.2, H + 0.25, H + 0.7, W.z0 - 0.2, W.z0 - 0.05, 'xXYzZ', 0.5); }
    // ---- the towers further off, at the corners the city blocks leave open ----
    const night = tod === 'night', bm = night ? skylineMat() : null;
    // the neighbouring blocks (BLOCKS, solid in the engine) are the city kit's edges now: see CITY
    { const m = night ? bm : sheen({ map: tex('#8f8c86', 1500, grid(6, 12, 'rgba(40,46,58,0.5)')) }, 'satin');
      for (const [x, z, w, h, d] of [[-62, -62, 30, 60, 30], [-62, 136, 30, 66, 30], [108, 136, 40, 40, 30], [108, -62, 34, 70, 30]]) {
        const t = night ? tower(w, h, d, m) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), m); t.position.set(x, 0, z); root.add(t); } }
    for (const [x, z, r, h] of [[-260, -300, 150, 34], [280, -280, 160, 40], [60, 340, 170, 30]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillM); m.position.set(x, h / 2 - 3, z); hills.add(m); }
  },
};

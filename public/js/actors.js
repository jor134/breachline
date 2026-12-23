// Characters, the player's own body, weapons and bombs. Each rigid piece is one merged mesh with vertex colours (one draw call).
import * as THREE from '../vendor/three.module.min.js';
import { loadM4, loadSidearm, loadNades } from './m4.js';
import { CHARS_ON, SUSPECT_MODELS, CIV_FILES, CIV_FEMALE, civIndex, loadChar, loadCivilian, Skin, mirror, align2 } from './chars.js';
const HQ = typeof location === 'undefined' || !new URLSearchParams(location.search).get('lite') || !!new URLSearchParams(location.search).get('m4');   // ?lite=1 (tests) keeps the built-in rifle unless &m4=1
import { sheen, vertexSheen } from './mats.js';
// motion-captured legs (quest-store, 8 Dec 2026): walking, running and standing come from real recorded movement
import { MOCAP, loadMocap, locomote, makePose, deathPose, clipPose, DEATHS } from './mocap.js';
import { Rag, ragBusy, trackSkin, HIPS, CHEST } from './ragdoll.js';
// where the officers are (your head and the others'), set by the game each frame: a hostage waits in despair, and waves for help once one is close
export const NEAR = [];
if (CHARS_ON && typeof fetch === 'function') loadMocap();
import { SOFT } from './gfx.js';
let blobGeo = null; const makeBlob = r => { if (!blobGeo) { blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2); } const m = new THREE.Mesh(blobGeo, SOFT.blob); m.scale.set(r * 2, 1, r * 2); m.renderOrder = 3; m.userData.packT = true; return m; };   // soft round shadow on the floor
import { WIRE_HEX } from './shared.js';
import { ObfLoader } from './store/obf.js';
// q246: the bombs are "Bomb" by heedongq (CC BY 4.0), the same model as Nineties Action Hero's, at 0.8 of its 55 cm there; the
// wires to cut, the cut-order tag and the status light are the game's, on top of it. Until it has loaded a bomb is a plain box.
const BOMB_K = 0.8, BOMB_TOP = 0.176 * BOMB_K, BOMB_FRONT = 0.122 * BOMB_K;
let bombModel = null; const bombWait = [];
if (typeof window !== 'undefined') new ObfLoader().load('models/props/bomb.glb', gl => { bombModel = gl.scene; bombModel.scale.setScalar(BOMB_K); bombModel.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); for (const b of bombWait.splice(0)) b.useModel(); }, undefined, () => { });
// Ground height under a point, for feet on stairs and slopes; the game sets it when a level loads (null: flat at the body's height).
export const GROUND = { y: null };

const geos = new Map();
const G = (key, make) => geos.get(key) || geos.set(key, make().toNonIndexed()).get(key);
const BOX = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const CYL = (r, len, r2 = r, seg = 10, open = false) => G(`c${r},${len},${r2},${seg},${open}`, () => new THREE.CylinderGeometry(r2, r, len, seg, 1, open));
const CAP = (r, len) => G(`k${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 3, 8));
const SPH = r => G(`s${r}`, () => new THREE.SphereGeometry(r, 12, 9));
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _c = new THREE.Color(), _v = new THREE.Vector3();
// part: [geometry, colour, x, y, z, rx, ry, rz]
export function merge(parts, gloss = 'satin') {
  const pos = [], nor = [], col = [];
  for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s); _n.getNormalMatrix(_m); _c.set(color);
    const pa = geo.attributes.position, na = geo.attributes.normal;
    for (let i = 0; i < pa.count; i++) { _v.fromBufferAttribute(pa, i).applyMatrix4(_m); pos.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(na, i).applyMatrix3(_n).normalize(); nor.push(_v.x, _v.y, _v.z); col.push(_c.r, _c.g, _c.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, vertexSheen(gloss));
}
const HP = Math.PI / 2;
const basic = c => new THREE.MeshBasicMaterial({ color: c });

// ---------- weapons ----------
let rifleGeo = null, rifleMagGeo = null;
// Holographic / red-dot reticle: drawn far downrange, and the shader only shows the part of it this eye sees through the sight window,
// so it stays on the point of aim wherever your eye sits behind the glass, and vanishes when you look past the housing - like the real thing.
function makeReticle(g, y, hx, hy, z, dotOnly) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const k = c.getContext('2d'); k.strokeStyle = k.fillStyle = '#ff3020'; k.lineWidth = 11;
  if (dotOnly) { k.beginPath(); k.arc(128, 128, 34, 0, 6.3); k.fill(); }
  else { k.beginPath(); k.arc(128, 128, 92, 0, 6.3); k.stroke(); k.beginPath(); k.arc(128, 128, 8, 0, 6.3); k.fill(); for (const [x, yy, w, h] of [[123, 14, 10, 30], [123, 212, 10, 30], [14, 123, 30, 10], [212, 123, 30, 10]]) k.fillRect(x, yy, w, h); }   // lines heavier than a real 1 MOA dot so a headset's pixels can show them
  const inv = new THREE.Matrix4();
  const ret = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { map: { value: new THREE.CanvasTexture(c) }, uInv: { value: inv }, uWin: { value: new THREE.Vector4(0, y, hx, hy) }, uZ: { value: z } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform sampler2D map; uniform mat4 uInv; uniform vec4 uWin; uniform float uZ; varying vec2 vUv; varying vec3 vW; void main(){ vec3 e = (uInv * vec4(cameraPosition, 1.0)).xyz; vec3 f = (uInv * vec4(vW, 1.0)).xyz; if (e.z <= uZ + 0.01) discard; vec3 p = e + (f - e) * ((uZ - e.z) / (f.z - e.z)); if (abs(p.x - uWin.x) > uWin.z || abs(p.y - uWin.y) > uWin.w) discard; vec4 c = texture2D(map, vUv); if (c.a < 0.05) discard; gl_FragColor = vec4(c.rgb * 2.2, c.a); }' }));
  ret.position.set(0, y, -60); ret.renderOrder = 20; ret.frustumCulled = false; ret.visible = false; ret.onBeforeRender = () => { inv.copy(g.matrixWorld).invert(); }; g.add(ret);
  return ret;
}
export function makeRifle(holo = false, hq = false) {   // built-in M4-pattern carbine (suspects; officers until the model below loads). hq: swap in the downloaded M4A1 (m4.js)
  const K = 0x17181a, TAN = 0x6f6352, GR = 0x2a2c2f, g = new THREE.Group();
  if (!rifleGeo) {
    rifleGeo = merge([
      [BOX(0.044, 0.05, 0.2), K, 0, 0.05, -0.04], [BOX(0.04, 0.045, 0.17), K, 0, 0.008, -0.035], [BOX(0.037, 0.06, 0.062), K, 0, -0.03, -0.1],
      [CYL(0.014, 0.19), K, 0, 0.05, 0.15, HP], [BOX(0.04, 0.085, 0.15), TAN, 0, 0.03, 0.2], [BOX(0.042, 0.11, 0.02), K, 0, 0.022, 0.283], [BOX(0.03, 0.02, 0.09), TAN, 0, -0.02, 0.17, -0.5],
      [BOX(0.032, 0.09, 0.04), K, 0, -0.052, 0.036, 0.32], [BOX(0.01, 0.006, 0.06), K, 0, -0.018, -0.03],
      [BOX(0.05, 0.052, 0.27), TAN, 0, 0.05, -0.275], [BOX(0.022, 0.008, 0.44), K, 0, 0.08, -0.17], [BOX(0.058, 0.02, 0.24), GR, 0, 0.05, -0.275], [BOX(0.02, 0.058, 0.24), GR, 0, 0.05, -0.275],
      [CYL(0.009, 0.1), K, 0, 0.05, -0.45, HP], [CYL(0.019, 0.17), 0x4f4b44, 0, 0.05, -0.565, HP], [CYL(0.016, 0.085, 0.013), K, 0, -0.018, -0.3],
      [BOX(0.04, 0.02, 0.075), K, 0, 0.094, -0.04], [BOX(0.004, 0.036, 0.05), K, -0.02, 0.122, -0.05], [BOX(0.004, 0.036, 0.05), K, 0.02, 0.122, -0.05], [BOX(0.044, 0.004, 0.05), K, 0, 0.142, -0.05], [BOX(0.04, 0.008, 0.05), K, 0, 0.108, -0.05], [BOX(0.03, 0.014, 0.022), GR, 0, 0.097, 0.008], [CYL(0.006, 0.012), GR, 0.024, 0.098, -0.02, 0, 0, HP],
      [BOX(0.04, 0.026, 0.075), TAN, 0, 0.097, -0.3], [CYL(0.013, 0.11), K, 0.04, 0.05, -0.36, HP], [CYL(0.016, 0.03), K, 0.04, 0.05, -0.425, HP], [CYL(0.011, 0.004), 0xfff4d0, 0.04, 0.05, -0.442, HP],
      [BOX(0.034, 0.014, 0.045), K, 0, 0.078, 0.075], [BOX(0.006, 0.026, 0.006), K, 0, 0.096, -0.39],
    ], 'metal').geometry;
    rifleMagGeo = merge([[BOX(0.027, 0.09, 0.056), GR, 0, -0.09, -0.1], [BOX(0.027, 0.08, 0.056), GR, 0, -0.165, -0.112, -0.28]], 'metal').geometry;
  }
  g.add(new THREE.Mesh(rifleGeo, vertexSheen('metal')));
  const mag = new THREE.Mesh(rifleMagGeo, vertexSheen('metal')); g.add(mag);
  const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.02, 0.06), basic(0xd0a040)); bolt.position.set(0.025, 0.055, -0.05); bolt.visible = false; g.add(bolt);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), basic(0xffd070)); flash.position.set(0, 0.05, -0.69); flash.visible = false; g.add(flash);
  let ret = null;
  if (holo) { ret = makeReticle(g, 0.126, 0.0165, 0.0125, -0.05, false); const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.028), new THREE.MeshBasicMaterial({ color: 0x40708a, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })); lens.position.set(0, 0.126, -0.07); lens.userData.lens = true; g.add(lens); }
  g.userData = { kind: 'rifle', mag, bolt, flash, ret, muzzle: new THREE.Vector3(0, 0.05, -0.65), light: new THREE.Vector3(0.04, 0.05, -0.45), magwell: new THREE.Vector3(0, -0.05, -0.1), rack: new THREE.Vector3(0, 0.078, 0.075), fore: new THREE.Vector3(0, -0.01, -0.3), sightY: 0.126 };
  if (hq && HQ) loadM4().then(({ body, magGeo, magMat }) => {   // swap in the model; every handling point moves to where it is on the real rifle
    const U0 = g.userData, keep = () => ({ pts: ['muzzle', 'light', 'magwell', 'rack', 'fore'].map(k => U0[k].clone()), sightY: U0.sightY, bolt: bolt.position.clone(), flash: flash.position.clone(), geo: mag.geometry, mat: mag.material }), lo = keep(), n0 = g.children.length;
    g.children[0].visible = false; g.add(body.clone());
    if (magGeo) { mag.geometry = magGeo; mag.material = magMat; }
    const light = merge([[CYL(0.013, 0.1), 0x17181a, 0, 0, 0, HP], [CYL(0.016, 0.028), 0x17181a, 0, 0, -0.06, HP], [CYL(0.011, 0.004), 0xfff4d0, 0, 0, -0.075, HP], [BOX(0.012, 0.02, 0.03), 0x17181a, -0.012, 0.004, 0.0]], 'metal'); light.position.set(0.036, 0.064, -0.46); g.add(light);   // weapon light on the right rail
    const U = g.userData, Y = 0.151; U.muzzle.set(0, 0.064, -0.665); U.light.set(0.036, 0.064, -0.54); U.magwell.set(0, -0.02, -0.14); U.rack.set(0, 0.09, 0.03); U.fore.set(0, -0.03, -0.31); U.sightY = Y;
    bolt.position.set(0.022, 0.07, -0.11); flash.position.set(0, 0.064, -0.7);
    if (ret) { ret.position.y = Y; ret.material.uniforms.uWin.value.set(0, Y, 0.0185, 0.0142); ret.material.uniforms.uZ.value = -0.054; g.children.forEach(c => { if (c.userData.lens) c.visible = false; }); }
    if (hq === 'lod') {   // someone else's rifle: the detailed model only when GUN_LOD says so (setGunDetail)
      const hi = keep(), extra = g.children.slice(n0), base = g.children[0];
      U.detail = on => { const v = on ? hi : lo; base.visible = !on; for (const o of extra) o.visible = on; ['muzzle', 'light', 'magwell', 'rack', 'fore'].forEach((k, i) => U[k].copy(v.pts[i])); U.sightY = v.sightY; bolt.position.copy(v.bolt); flash.position.copy(v.flash); mag.geometry = v.geo; mag.material = v.mat; U.hi = on; };
      U.detail(false);
    }
  }).catch(e => console.warn('rifle model not loaded', e));
  return g;
}
let pistolGeo = null;
// Other people's guns (players and AI squadmates): the light built-in models, or the detailed downloads up close in QUALITY graphics.
// Your own guns are always the detailed ones. game.js keeps eye (where you look from) and quality up to date.
export const GUN_LOD = { eye: new THREE.Vector3(0, -1e4, 0), quality: false, near: 2.5, far: 3.5 };
// quest-store: the pistol's suppressor, an option (MENU > SUPPRESSOR), kept on this headset. Only your own pistol shows it; with it on
// the muzzle (shot origin and flash) moves to its end and the shot is quieter (audio.js).
export const SUPP = { on: (() => { try { return localStorage.getItem('ych_supp') === '1'; } catch (e) { return false; } })() };
const OWN_PISTOLS = [];
export function setSuppressor(on) {
  SUPP.on = !!on; try { localStorage.setItem('ych_supp', SUPP.on ? '1' : '0'); } catch (e) { }
  for (const g of OWN_PISTOLS) { const U = g.userData; U.supp.visible = SUPP.on; U.muzzle.copy(SUPP.on ? U.muzzleS : U.muzzle0); U.flash.position.copy(U.muzzle).add(new THREE.Vector3(0, 0, -0.02)); U.flash.scale.setScalar(SUPP.on ? 0.35 : 1); }
}
export function makePistol(holo = false, hq = false) {   // built-in pistol; hq: the downloaded pistol once it loads (m4.js), holo: its red dot
  const K = 0x17181a, g = new THREE.Group();
  if (!pistolGeo) pistolGeo = merge([[BOX(0.03, 0.11, 0.046), K, 0, -0.02, 0.018, 0.2], [BOX(0.028, 0.02, 0.15), K, 0, 0.022, -0.045], [BOX(0.008, 0.03, 0.05), K, 0, -0.003, -0.02], [BOX(0.026, 0.02, 0.05), 0x24262a, 0, 0.005, -0.1]], 'plastic').geometry;
  g.add(new THREE.Mesh(pistolGeo, vertexSheen('plastic')));
  const slide = merge([[BOX(0.029, 0.03, 0.19), 0x2a2d31, 0, 0, 0], [BOX(0.005, 0.012, 0.005), 0xf0f0f0, 0, 0.02, -0.085], [BOX(0.016, 0.012, 0.006), K, 0, 0.02, 0.085]], 'metal'); slide.position.set(0, 0.047, -0.05); g.add(slide);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.05), sheen({ color: 0x3a3f45 }, 'metal')); mag.position.set(0, -0.082, 0.03); g.add(mag);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), basic(0xffd070)); flash.position.set(0, 0.045, -0.18); flash.visible = false; g.add(flash);
  g.userData = { kind: 'pistol', mag, slide, slideZ: -0.05, flash, muzzle: new THREE.Vector3(0, 0.045, -0.15), light: new THREE.Vector3(0, 0.02, -0.15), magwell: new THREE.Vector3(0, -0.09, 0.03), rack: new THREE.Vector3(0, 0.05, 0.03), sightY: 0.074 };
  if (hq && HQ) loadSidearm().then(({ frame, slide: sl, plate, pts: P, supp }) => {   // the downloaded pistol: frame with the red dot, the bolt that locks back, the magazine
    const U0 = g.userData, keep = () => ({ pts: ['muzzle', 'light', 'magwell', 'rack'].map(k => U0[k].clone()), sightY: U0.sightY, slide: U0.slide, slideZ: U0.slideZ, flash: flash.position.clone(), geo: mag.geometry, mat: mag.material, mp: mag.position.clone() }), lo = keep();
    g.children[0].visible = false; slide.visible = false; const f2 = frame.clone(); g.add(f2); const s2 = sl.clone(); g.add(s2);
    mag.geometry = plate.geo; mag.material = plate.mat; mag.position.set(0, 0, 0);
    const U = g.userData; U.slide = s2; U.slideZ = 0; U.muzzle.copy(P.muzzle); U.light.copy(P.light); U.magwell.copy(P.magwell); U.rack.copy(P.rack); U.sightY = P.sightY; flash.position.copy(P.muzzle).add(new THREE.Vector3(0, 0, -0.02));
    if (holo) { U.ret = makeReticle(f2, P.sightY, P.sightW, P.sightH, P.sightZ, true); U.ret.visible = false; }
    if (holo && supp.children.length && P.suppTip) { U.supp = supp.clone(); g.add(U.supp); U.muzzle0 = P.muzzle.clone(); U.muzzleS = P.suppTip.clone(); OWN_PISTOLS.push(g); setSuppressor(SUPP.on); }
    if (hq === 'lod') {   // someone else's pistol: the detailed model only when GUN_LOD says so
      const hi = keep(), base = g.children[0];
      U.detail = on => { const v = on ? hi : lo; base.visible = !on; slide.visible = !on; f2.visible = s2.visible = on; ['muzzle', 'light', 'magwell', 'rack'].forEach((k, i) => U[k].copy(v.pts[i])); U.sightY = v.sightY; U.slide = v.slide; U.slideZ = v.slideZ; flash.position.copy(v.flash); mag.geometry = v.geo; mag.material = v.mat; mag.position.copy(v.mp); U.hi = on; };
      U.detail(false);
    }
  }).catch(e => console.warn('pistol model not loaded', e));
  return g;
}
// quest-store: the downloaded magazine was cut out of the receiver mesh, so its top is open. Drawn two-sided, its inside walls fill
// the opening instead of showing through. (A separate lid box was tried: it was textured with the whole atlas and showed up as a
// floating plate on other players' and bots' magazines.)
let magMat2 = null;
export const makeMag = (kind, hq = false) => { const m = makeMag0(kind); if (hq && HQ && kind === 'pistol') loadSidearm().then(r => { if (r.magLoose) { m.geometry = r.magLoose; m.material = r.plate.mat; } }).catch(() => { }); if (hq && HQ && kind === 'rifle') loadM4().then(r => { if (r.magLoose) { m.geometry = r.magLoose; m.material = magMat2 || (magMat2 = Object.assign(r.magMat.clone(), { side: THREE.DoubleSide })); } }).catch(() => { }); return m; };
const makeMag0 = kind => kind === 'pistol' ? new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.11, 0.04), sheen({ color: 0x3a3f45 }, 'metal')) : new THREE.Mesh(merge([[BOX(0.027, 0.09, 0.056), 0x2a2c2f, 0, 0.02, 0], [BOX(0.027, 0.08, 0.056), 0x2a2c2f, 0, -0.055, -0.012, -0.28]], 'metal').geometry, vertexSheen('metal'));

// quest-store: the built-in grenade until the downloaded M84 / M18 models arrive, then their geometry and material
export const makeNade = kind => { const m = makeNade0(kind); if (HQ) loadNades().then(N => { const d = N[kind === 'flash' ? 'flash' : 'smoke']; if (d) { m.geometry = d.geo; m.material = d.mat; } }).catch(e => console.warn('grenade models not loaded', e)); return m; };
const makeNade0 = kind => kind === 'flash' ? merge([[CYL(0.022, 0.09), 0x5a6048, 0, 0, 0], [CYL(0.018, 0.02), 0x9aa0a8, 0, 0.055, 0], [BOX(0.008, 0.07, 0.02), 0x9aa0a8, 0.024, 0.02, 0]], 'metal') : merge([[CYL(0.027, 0.1), 0x6a6e72, 0, 0, 0], [CYL(0.027, 0.016), 0xd8d8d8, 0, 0.03, 0], [CYL(0.016, 0.02), 0x30343a, 0, 0.06, 0]], 'metal');
export function makeTool(kind) {
  const ST = 0xb8bcc2, K = 0x17181a, R = 0xb02a2a;
  if (kind === 'cam') return merge([[BOX(0.03, 0.03, 0.1), K, 0, 0, 0.03], [BOX(0.05, 0.035, 0.006), 0x2a4a5a, 0, 0.03, 0.03, -0.5], [CYL(0.004, 0.22), K, 0, -0.01, -0.12, HP], [BOX(0.014, 0.014, 0.02), ST, 0, -0.012, -0.235]], 'plastic');
  return kind === 'pick' ? merge([[BOX(0.02, 0.022, 0.09), K, 0, 0, 0.03], [CYL(0.0025, 0.1), ST, 0, 0.004, -0.06, HP], [BOX(0.004, 0.012, 0.004), ST, 0, 0.01, -0.108], [BOX(0.006, 0.003, 0.1), ST, 0.012, -0.008, -0.04], [BOX(0.006, 0.02, 0.003), ST, 0.012, 0.0, -0.09]], 'metal')
    : merge([[BOX(0.016, 0.016, 0.11), R, -0.016, 0, 0.045, 0, 0.14], [BOX(0.016, 0.016, 0.11), R, 0.016, 0, 0.045, 0, -0.14], [CYL(0.01, 0.014), ST, 0, 0, -0.012], [BOX(0.01, 0.012, 0.05), ST, -0.006, 0, -0.04, 0, -0.08], [BOX(0.01, 0.012, 0.05), ST, 0.006, 0, -0.04, 0, 0.08]], 'plastic');
}

// ---------- people ----------
const SKIN = [0x8a5a3c, 0xc79a7b, 0x6b4630, 0xd8ad8c];
// suspects: v even = field jacket, face wrap, sunglasses, backpack; v odd = hooded sweatshirt and bandana. Colours vary per suspect.
const JACKET = [[0x5f6340, 0x33291f, 0x1f232b, 0x8b8b86], [0x4a4f5c, 0x2a2a2a, 0x2b2f38, 0x6e6a60]];
const HOODIE = [[0x2e2e30, 0x4a4b4e, 0x7a3fa0, 0x2aa0b0], [0x3b3f48, 0x2a2c30, 0xa03030, 0x1a1a1a]];
const CIVC = [[0xd9d2c2, 0x4a5568, 0x3a2a1c], [0x8fa8c8, 0x3b3b3b, 0x151515], [0xc88f8f, 0x565a70, 0x6a4a2a], [0xe0d8c8, 0x6b5a48, 0x9a9a9a]];
// two-bone solve for the suspects' motion-captured legs (the squad's own copy lives in Body.attachSkin): where the knee goes
const _mA = new THREE.Vector3(), _mB = new THREE.Vector3(), _mC = new THREE.Vector3();
// an officer going down keeps the heading he had as he fell (a downed player's headset still turns)
function yaw0Of(body, yaw) { const D0 = body.G.dead; if (D0.yaw === undefined) D0.yaw = yaw; return D0.yaw; }
function kneeAt(root, tgt, L1, L2, pole, out) { const d = _mA.copy(tgt).sub(root), len = Math.max(0.02, d.length()); d.multiplyScalar(1 / len); const dd = Math.min(len, L1 + L2 - 0.002), along = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - along * along)); _mB.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(root).addScaledVector(d, along).addScaledVector(_mB, h); }
export class Human {
  constructor(kind, v, id = 0) {
    const s = kind === 's', skin = SKIN[v % 4]; let up, sleeve, hand, leg, shoe, sole = 0xe8e8e8;
    if (s && v === 4) {   // the high-value target: tailored charcoal suit, open collar, no mask
      const suit = 0x2b2d33, shirt = 0xe9e6df, hair = 0x1e1813; sleeve = suit; hand = skin; leg = suit; shoe = 0x15110e; sole = 0x15110e;
      up = [[BOX(0.44, 0.56, 0.25), suit, 0, 0.3, 0], [BOX(0.12, 0.3, 0.02), shirt, 0, 0.42, 0.127], [BOX(0.1, 0.26, 0.022), suit, -0.08, 0.4, 0.128, 0, 0, 0.18], [BOX(0.1, 0.26, 0.022), suit, 0.08, 0.4, 0.128, 0, 0, -0.18],
        [BOX(0.46, 0.08, 0.27), suit, 0, 0.56, 0], [BOX(0.08, 0.012, 0.02), shirt, -0.15, 0.48, 0.13], [CYL(0.05, 0.1), skin, 0, 0.62, 0], [SPH(0.112), skin, 0, 0.74, 0], [BOX(0.2, 0.06, 0.2), hair, 0, 0.83, -0.02], [BOX(0.2, 0.12, 0.05), hair, 0, 0.76, -0.095], [BOX(0.1, 0.03, 0.03), 0x3a2a20, 0, 0.715, 0.1]];
    } else if (s && v % 2 === 0) {
      const [jk, inner, jeans, wrap] = JACKET[(v >> 1) % 2]; sleeve = jk; hand = skin; leg = jeans; shoe = 0x3a2e26;
      up = [[BOX(0.45, 0.56, 0.27), jk, 0, 0.3, 0], [BOX(0.47, 0.1, 0.29), jk, 0, 0.03, 0], [BOX(0.11, 0.52, 0.02), inner, 0, 0.3, 0.136], [BOX(0.12, 0.09, 0.02), jk, -0.14, 0.4, 0.14], [BOX(0.12, 0.09, 0.02), jk, 0.14, 0.4, 0.14], [BOX(0.13, 0.11, 0.02), jk, -0.14, 0.13, 0.14], [BOX(0.13, 0.11, 0.02), jk, 0.14, 0.13, 0.14],
        [BOX(0.3, 0.4, 0.15), 0x4a3d2c, 0, 0.3, -0.2], [BOX(0.04, 0.5, 0.02), 0x4a3d2c, -0.15, 0.33, 0.137], [BOX(0.04, 0.5, 0.02), 0x4a3d2c, 0.15, 0.33, 0.137],
        [CYL(0.1, 0.14, 0.085), wrap, 0, 0.62, 0], [SPH(0.118), wrap, 0, 0.75, 0], [BOX(0.15, 0.05, 0.03), skin, 0, 0.77, 0.095], [BOX(0.17, 0.042, 0.03), 0x0c0c0c, 0, 0.775, 0.108], [BOX(0.17, 0.1, 0.05), wrap, 0, 0.7, 0.09]];
    } else if (s) {
      const [hd, jeans, band, glove] = HOODIE[(v >> 1) % 2]; sleeve = hd; hand = glove; leg = jeans; shoe = 0x8a7a66; sole = 0x8a7a66;
      up = [[BOX(0.47, 0.6, 0.28), hd, 0, 0.29, 0], [BOX(0.27, 0.13, 0.02), hd, 0, 0.1, 0.146], [BOX(0.47, 0.06, 0.29), hd, 0, 0.01, 0],
        [CYL(0.11, 0.12, 0.1), hd, 0, 0.62, 0], [SPH(0.138), hd, 0, 0.755, -0.012], [BOX(0.13, 0.05, 0.03), skin, 0, 0.785, 0.112], [BOX(0.16, 0.09, 0.04), band, 0, 0.715, 0.108], [CYL(0.075, 0.1, 0.005, 4), band, 0, 0.635, 0.105, Math.PI, 0.785]];
    } else {
      const [shirt, pants, hair] = CIVC[v % 4]; sleeve = shirt; hand = skin; leg = pants; shoe = 0x2a2a2a;
      up = [[BOX(0.42, 0.56, 0.24), shirt, 0, 0.3, 0], [CYL(0.05, 0.1), skin, 0, 0.62, 0], [SPH(0.112), skin, 0, 0.74, 0], [BOX(0.2, 0.09, 0.21), hair, 0, 0.82, -0.015], [BOX(0.2, 0.14, 0.05), hair, 0, 0.74, -0.095]];
    }
    // Skeleton: root > body > hips, two legs (hip > thigh, knee > shin + shoe), upper (torso + head) > two arms (shoulder > upper arm, elbow > forearm + hand).
    const g = this.g = new THREE.Group(); g.rotation.order = 'YXZ'; const body = this.body = new THREE.Group(); g.add(body);
    this.upper = new THREE.Group(); this.upper.position.y = 0.9; body.add(this.upper); this.upper.add(merge(up, 'cloth'));
    this.arms = [-1, 1].map(sx => { const sh = new THREE.Group(), el = new THREE.Group(); sh.position.set(sx * 0.275, 0.5, 0); el.position.y = -0.3; sh.add(merge([[CAP(0.056, 0.2), sleeve, 0, -0.15, 0]], 'cloth'), el); el.add(merge([[CAP(0.05, 0.18), sleeve, 0, -0.13, 0], [SPH(0.05), hand, 0, -0.29, 0]], 'cloth')); this.upper.add(sh); return { sh, el }; });
    this.legs = [-1, 1].map(sx => { const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(sx * 0.1, 0.9, 0); knee.position.y = -0.43; hip.add(merge([[CAP(0.082, 0.28), leg, 0, -0.2, 0]], 'cloth'), knee); knee.add(merge([[CAP(0.07, 0.28), leg, 0, -0.2, 0], [BOX(0.11, 0.07, 0.26), shoe, 0, -0.42, 0.05], [BOX(0.115, 0.025, 0.265), sole, 0, -0.46, 0.05]], 'cloth')); body.add(hip); return { hip, knee }; });
    body.add(merge([[BOX(0.4, 0.18, 0.24), leg, 0, 0.86, 0]], 'cloth'));
    if (s && v === 4) { this.gun = makePistol(false, true); this.gun.position.set(0, -0.3, 0.03); this.gun.rotation.set(-HP, 0, Math.PI); this.arms[1].el.add(this.gun); }
    else if (s) { this.gun = makeRifle(); this.gun.position.set(0, -0.3, 0.03); this.gun.rotation.set(-HP, 0, Math.PI); this.arms[1].el.add(this.gun); }
    this.did = id; this.v0 = v; this.kind = kind; this.st = ''; this.first = true; this.flashT = 0; this.flinch = 0; this.phase = Math.random() * 6; this.idle = Math.random() * 9; this.speed = 0;
    this.fwd = 1; this.side = 0; this.fl = 0; this.fl0 = 0; this.rlT = 0; this.buckle = 0; this.footSink = 0; this.phase0 = Math.random() * 6;
    this.female = !s && !!CIV_FEMALE[CIV_FILES[civIndex(id, v)]];   // the civilian model loadCivilian picks below (hostage voices match it)
    this.p0 = new THREE.Vector3(); this.p1 = new THREE.Vector3(); this.y0 = 0; this.y1 = 0; this.it = 0; this.dur = 0.07; this.lastT = 0;
    this.cur = Object.assign({}, REST); this.tgt = Object.assign({}, REST); this.blob = makeBlob(0.5); g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    // everyone wears a downloaded model (suspects, the boss in his suit, civilians); the stick rig above keeps animating, invisibly, and drives its bones
    if (CHARS_ON) (s ? loadChar(v === 4 ? 'boss' : SUSPECT_MODELS[v % SUSPECT_MODELS.length]) : loadCivilian(civIndex(id, v))).then(t => t && this.attachSkin(t)).catch(e => console.warn('character model not loaded', e));
  }
  attachSkin(tpl) {
    const g = this.g, keepQ = g.quaternion.clone(), keepP = g.position.clone(); g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true);
    let sk; try { sk = new Skin(tpl, g); } catch (e) { console.error('character rig failed', tpl.id, e); g.position.copy(keepP); g.quaternion.copy(keepQ); return; }
    this.skin = sk; const r = sk.role, gun = this.gun;
    // the built-in figure stays until the model has actually been drawn once, so a model the headset cannot draw never leaves an empty space
    const old = []; g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) { let p = o, inGun = false; while (p) { if (p === gun) inGun = true; p = p.parent; } if (!inGun) old.push(o); } });
    // any piece counts, the lighter distance versions included: a hostage first seen from far off only ever draws those,
    // and waiting on the full model there left the built-in figure standing beside it
    const skins = []; sk.wrap.traverse(o => { if (o.isSkinnedMesh) skins.push(o); });
    const drawn = () => { for (const m of skins) m.onAfterRender = () => { }; for (const o of old) o.visible = false; };
    for (const m of skins) m.onAfterRender = drawn;
    this.W = new Map(); this.D = { b: new THREE.Quaternion(), u: new THREE.Quaternion(), sh: [new THREE.Quaternion(), new THREE.Quaternion()], el: [new THREE.Quaternion(), new THREE.Quaternion()], hp: [new THREE.Quaternion(), new THREE.Quaternion()], kn: [new THREE.Quaternion(), new THREE.Quaternion()] };
    this.Wq = sk.bones.map(() => new THREE.Quaternion()); this.Iq = new THREE.Quaternion();
    this.poseSkin(true);
    if (gun) {   // the rifle moves from the stick arm into the model's right hand, keeping its angle to the forearm
      const hi = r.hand.R, Hq = sk.gq[hi], Hp = sk.gp[hi], s = sk.sc[hi];
      const gq = mirror(new THREE.Quaternion().setFromEuler(new THREE.Euler(-HP, 0, Math.PI))), gp = new THREE.Vector3(-0.275, 0.8, 0.03).add(new THREE.Vector3(-0.275, 0.81, 0).negate().add(Hp));
      gp.add(new THREE.Vector3(0, 0, 0.04));
      const iq = Hq.clone().invert(); gun.parent.remove(gun); sk.bones[hi].add(gun);
      gun.position.copy(gp.sub(Hp).applyQuaternion(iq).multiplyScalar(1 / s)); gun.quaternion.copy(iq.multiply(gq)); gun.scale.setScalar(1 / s);
      if (gun.userData.kind === 'rifle') {   // a rifle is held like the squad's (holdRifle): it lives in the model's frame; this is its place in the hand otherwise
        this.gunHand = { p: gun.position.clone(), q: gun.quaternion.clone(), s: gun.scale.x }; sk.bones[hi].remove(gun); g.add(gun); gun.matrixAutoUpdate = false; this.gunToHand(sk, r);
      }
    }
    g.position.copy(keepP); g.quaternion.copy(keepQ);
  }
  // A hostage's death (Mixamo clips, tools/hostage_bake.py): executed by a suspect, the assassination (the game marks it from the
  // suspect's shots, game.js 'ns'); otherwise doubling over, or one of the rifle pack's falls. Kneeling when it happens, the clip
  // joins at the moment its hips come down to kneeling height (k0); already down when first seen, its last frame.
  civDeath(prev) {
    const C = MOCAP.clips, exec = this.dieAs && performance.now() / 1000 - this.dieAsT < 1.5;
    const kneel = prev && !UPRIGHT[prev] && prev !== 'x', name = exec && C.h_die_exec ? 'h_die_exec' : (kneel || (this.did | 0) % 2) && C.h_die_kick ? 'h_die_kick' : DEATHS[((this.did | 0) * 7) % DEATHS.length], c = C[name];
    return { name, t: !prev ? 99 : UPRIGHT[prev] || prev === 'x' || !c || c.k0 === undefined ? 0 : c.k0 };
  }
  // Hostage clips each frame. Full body: held as a shield, "taken hostage" (once, then its last frame). Upper body only, over the
  // kneeling legs the server counts on for its hit spheres: waiting ('w'), despair (hands to the head), or waving for help once an
  // officer is within 10 m (one of two waves, by person); a non-fatal hit, the flinch (h_hit) for its length. Kneeling with hands
  // up, restrained, lying: the hand-made poses as before.
  hostageAnim(dt) {
    const C = MOCAP.clips; if (this.kind !== 'c' || !this.skin || !MOCAP.on() || !C || !C.h_defeat) { this.full = null; this.layW = 0; return; }
    const st = this.st, p = this.g.position;
    this.full = st === 'x' && C.h_taken ? { name: 'h_taken', t: (this.takenT = (this.takenT || 0) + dt), hold: true } : null;
    if (this.hitT !== undefined && this.hitT >= 0) { this.hitT += dt; if (this.hitT > C.h_hit.dur) this.hitT = -1; }
    let want = null;
    if (this.hitT >= 0 && (st === 'w' || st === 'y')) want = 'h_hit';
    else if (st === 'w') { let near = false; for (const q of NEAR) if (Math.abs(q.y - p.y - 1.5) < 2 && Math.hypot(q.x - p.x, q.z - p.z) < 10) { near = true; break; } want = near ? ((this.did | 0) % 2 ? 'h_wave' : 'h_wave_hurt') : C.h_worker && ((this.did | 0) * 5 + (this.v0 | 0)) % 3 === 0 ? 'h_worker' : 'h_defeat'; }   // waiting: despair, or (a third of them) the worker's weary idle
    // a new clip fades the layer out, swaps, and fades back in (the flinch cuts in at once)
    if (want !== this.lay) { if (want === 'h_hit' || !this.lay || this.layW < 0.05) { this.lay = want; this.layT = want === 'h_hit' ? this.hitT : (this.did | 0) * 1.7; } }
    const tw = want && want === this.lay ? 1 : 0; this.layW = (this.layW || 0) + (tw - (this.layW || 0)) * Math.min(1, dt * (this.lay === 'h_hit' ? 8 : 3));
    if (this.lay) this.layT = this.lay === 'h_hit' ? this.hitT : this.layT + dt;
    if (!this.lay || this.layW < 0.01) { this.layW = 0; if (!want) this.lay = null; }
  }
  // copy the stick rig's joints onto the model's bones (mirrored, so the rifle sits in the right hand)
  poseSkin(rest) {
    const sk = this.skin, r = sk.role, D = this.D, W = this.W, I = this.Iq, q = this.Wq;
    if (rest) { for (const k of ['b', 'u']) D[k].identity(); for (const k of ['sh', 'el', 'hp', 'kn']) D[k].forEach(x => x.identity()); sk.hipsOff.set(0, 0, 0); }
    else {
      mirror(this.body.quaternion, D.b); const ug = _q1.copy(this.body.quaternion).multiply(this.upper.quaternion); mirror(ug, D.u);
      for (let k = 0; k < 2; k++) { const a = this.arms[k], l = this.legs[k], sh = _q2.copy(ug).multiply(a.sh.quaternion); mirror(sh, D.sh[k]); mirror(sh.multiply(a.el.quaternion), D.el[k]);
        const hp = _q2.copy(this.body.quaternion).multiply(l.hip.quaternion); mirror(hp, D.hp[k]); mirror(hp.multiply(l.knee.quaternion), D.kn[k]); }
      sk.hipsOff.set(0, this.body.position.y, 0);
    }
    // motion-captured legs and hips, blended over the stick rig's by this.mw (see update)
    const mw = !rest && MOCAP.on() && this.mw > 0.01 ? this.mw : 0, F = this.Df || (this.Df = [new THREE.Quaternion(), new THREE.Quaternion()]);
    F[0].copy(D.kn[0]); F[1].copy(D.kn[1]);
    if (mw) {
      const L = this.legLen || (this.legLen = sk.restP[r.thigh.L].distanceTo(sk.restP[r.shin.L]) + sk.restP[r.shin.L].distanceTo(sk.restP[r.foot.L]));
      const P = locomote(this.ms || (this.ms = {}), this.mp || (this.mp = makePose()), this.mdt || 0, this.mlx || 0, this.mlz || 0, this.fl & 2 ? 1 : 0, this.fl & 1 ? 'aim' : 'idle', L), R = MOCAP.R;
      // legs: a two-bone solve to the recorded foot positions (like the squad's), so the knees bend the right way whatever the
      // model's proportions; the knee points where the recorded thigh points it. Blended with the stick rig's angles by mw.
      const LG = this.mleg || (this.mleg = ['L', 'R'].map(S => { const t = sk.restP[r.thigh[S]], k2 = sk.restP[r.shin[S]], f = sk.restP[r.foot[S]];
        const ti = sk.par.indexOf(r.foot[S]), toe = ti >= 0 ? sk.restP[ti].clone().sub(f) : new THREE.Vector3(0, 0, 1);
        return { S, yaw0: Math.atan2(toe.x, toe.z), foot: f.clone(), d0: k2.clone().sub(t).normalize(), s0: f.clone().sub(k2).normalize(), L1: t.distanceTo(k2), L2: k2.distanceTo(f), ft: new THREE.Vector3(), knee: new THREE.Vector3(), pole: new THREE.Vector3(), tq: new THREE.Quaternion(), sq: new THREE.Quaternion() }; }));
      for (const [S, k] of [['R', 1], ['L', 0]]) { const Lg = LG[S === 'L' ? 0 : 1];
        Lg.ft.copy(Lg.foot).addScaledVector(P.feet[S === 'L' ? 0 : 1], L); Lg.pole.set(0, 0, 1).applyQuaternion(P.q[R['thigh' + S]]);
        Lg.th = gp => { kneeAt(gp, Lg.ft, Lg.L1, Lg.L2, Lg.pole, Lg.knee); align2(Lg.d0, _kneeFwd, _mC.copy(Lg.knee).sub(gp), Lg.pole, Lg.tq).multiply(sk.restQ[r.thigh[S]]); return mw >= 1 ? Lg.tq : sk.rig(r.thigh[S], D.hp[k], _q1).slerp(Lg.tq, mw).clone(); };
        Lg.sh = gp => { align2(Lg.s0, _kneeFwd, _mC.copy(Lg.ft).sub(gp), Lg.pole, Lg.sq).multiply(sk.restQ[r.shin[S]]); return mw >= 1 ? Lg.sq : sk.rig(r.shin[S], D.kn[k], _q1).slerp(Lg.sq, mw).clone(); };
        F[k].slerp(_q2.copy(P.q[R['foot' + S]]).multiply(_q4.setFromAxisAngle(UPY, -Lg.yaw0)), mw); }
      D.b.slerp(P.q[R.hips], mw * 0.7);
      // hips: the recorded sway and bob, but not the rifle stance's lowered hips (the legs stay nearly straight, as the stick rig's do)
      this.mhy = (this.mhy ?? P.hips.y) + (P.hips.y - (this.mhy ?? P.hips.y)) * Math.min(1, (this.mdt || 0) * 1.5);
      sk.hipsOff.set(P.hips.x * L * mw, sk.hipsOff.y + (P.hips.y - this.mhy) * L * mw, P.hips.z * L * mw);
    }
    // a recorded death: every joint from the clip, the hips carrying the fall (forwards, backwards, sideways) across the floor
    const FB = !rest && MOCAP.on() ? this.death || this.full : null;
    if (FB) {
      const P = deathPose(FB.name, FB.t, this.dp || (this.dp = makePose())), R = MOCAP.R;
      const L = this.legLen || (this.legLen = sk.restP[r.thigh.L].distanceTo(sk.restP[r.shin.L]) + sk.restP[r.shin.L].distanceTo(sk.restP[r.foot.L]));
      W.clear(); let m = 0; const set = (i, Dq) => { if (i >= 0) W.set(i, sk.rig(i, Dq, q[m++])); };
      set(r.hips, P.q[R.hips]); r.spine.forEach((i, k) => set(i, P.q[R['spine' + Math.min(2, Math.round(k * 2 / Math.max(1, r.spine.length - 1)))]])); set(r.neck, P.q[R.neck]); set(r.head, P.q[R.head]);
      for (const S of ['L', 'R']) { set(r.up[S], P.q[R['up' + S]]); set(r.fore[S], P.q[R['fore' + S]]); set(r.hand[S], P.q[R['hand' + S]]); set(r.thigh[S], P.q[R['thigh' + S]]); set(r.shin[S], P.q[R['shin' + S]]);
        const ti = sk.par.indexOf(r.foot[S]), toe = ti >= 0 ? sk.restP[ti].clone().sub(sk.restP[r.foot[S]]) : null; set(r.foot[S], _q2.copy(P.q[R['foot' + S]]).multiply(_q4.setFromAxisAngle(UPY, toe ? -Math.atan2(toe.x, toe.z) : 0))); sk.str[r.fore[S]] = sk.str[r.hand[S]] = 1; }
      sk.hipsOff.set(FB.hold ? 0 : P.hips.x * L, P.hips.y * L, FB.hold ? 0 : P.hips.z * L);   // held as a shield: he places her, the clip only bends her
      sk.solve(W);
      if (this.gun && this.gun.parent === this.g) this.gunToHand(sk, r);
      return;
    }
    W.clear(); let n = 0; const put = (i, Dq) => { if (i >= 0) W.set(i, sk.rig(i, Dq, q[n++])); };
    put(r.hips, D.b); r.spine.forEach((i, k) => put(i, _q3.copy(D.b).slerp(D.u, (k + 1) / r.spine.length))); put(r.neck, rest ? D.u : _q4.copy(D.u).multiply(_q2.setFromAxisAngle(UPY, (this.hl || 0) * 0.35))); put(r.head, rest ? D.u : _q4.copy(D.u).multiply(_q2.setFromAxisAngle(UPY, (this.hl || 0) * 0.85)));
    // model right (-x) <- rig +x side (index 1); model left <- rig index 0
    for (const [S, k] of [['R', 1], ['L', 0]]) { put(r.up[S], D.sh[k]); put(r.fore[S], D.el[k]); put(r.hand[S], D.el[k]); if (mw) { const Lg = this.mleg[S === 'L' ? 0 : 1]; W.set(r.thigh[S], Lg.th); W.set(r.shin[S], Lg.sh); } else { put(r.thigh[S], D.hp[k]); put(r.shin[S], D.kn[k]); } put(r.foot[S], F[k]); }
    // a hostage's upper-body clip over the kneeling legs (hostageAnim): spine, neck, head and arms from the clip, by its weight
    if (!rest && this.lay && this.layW > 0) { const P = clipPose(this.lay, this.layT, this.lp || (this.lp = makePose())), R = MOCAP.R;
      if (P) { const mix = (i, Dq) => { const cur = W.get(i); if (i < 0 || !cur || typeof cur === 'function') return; cur.slerp(sk.rig(i, Dq, _q2), this.layW); };
        r.spine.forEach((i, k) => mix(i, P.q[R['spine' + Math.min(2, Math.round(k * 2 / Math.max(1, r.spine.length - 1)))]])); mix(r.neck, P.q[R.neck]); mix(r.head, P.q[R.head]);
        for (const S of ['L', 'R']) { mix(r.up[S], P.q[R['up' + S]]); mix(r.fore[S], P.q[R['fore' + S]]); mix(r.hand[S], P.q[R['hand' + S]]); } } }
    sk.solve(W);
    if (!rest && this.gun && this.gun.parent === this.g) { if (this.hold) this.holdRifle(sk, r, W); else this.gunToHand(sk, r); }
  }
  // Ragdoll (q219, ragdoll.js). Shot down while we watched: the recorded death plays for 0.2 s, then the body goes limp, pushed the
  // way the shot went. Already dead when first seen: the clip's last frame, as before. Arrested or helped up: back to the animation.
  ragTick() {
    const sk = this.skin; if (!sk || !MOCAP.on()) return; const D = this.death, rag = sk.rag;
    if (D) {
      if (D.live === undefined) { D.live = D.t < 50; D.t0 = D.t; }
      if (rag && rag.powered) { rag.limp(this.p1); D.rag = true; }
      if (D.live && !D.rag) { if (!sk.onSolved) trackSkin(sk, this.g);
        if (D.t - D.t0 >= 0.2) { D.rag = true; if (ragBusy()) sk.onSolved = null; else { const r = new Rag(sk, this.g, { anchor: this.p1, drift: 1.2 }), h = this.hitInfo; if (h && performance.now() - h.at < 3000) r.hit(h.pt, h.dir, h.dv); } } }
    } else if (rag && !rag.powered) rag.release(0.45);
  }
  // A hit (game.js, from the shot's line or the blow's direction): a body already limp takes the push; a living one staggers (a hit
  // reaction, the feet planted); a lethal one keeps the push for the ragdoll that starts as he falls.
  ragHit(pt, dir, dv, stagger, dead) {
    this.hitInfo = { pt: pt.clone(), dir: dir.clone(), dv, at: performance.now() };
    const sk = this.skin; if (!sk || !MOCAP.on()) return;
    if (sk.rag) return sk.rag.hit(pt, dir, dv);
    if (dead || this.death || ragBusy()) return;
    new Rag(sk, this.g, { powered: stagger ? 1.1 : 0.6 }).hit(pt, dir, dv);
  }
  // A new server position arrives ~15 times a second: glide to it at constant speed over one interval instead of chasing it.
  target(x, y, z, yaw, st, flags) {   // flags: 1 armed, 2 crouched, 4 changing magazines, 8 working on someone (kneeling)
    const armed = flags & 1; this.fl = flags | 0;
    const now = performance.now() / 1000;
    if (this.first) { this.g.position.set(x, y, z); this.g.rotation.y = yaw; this.first = false; this.lastT = now - 0.07; }
    this.dur = Math.max(0.04, Math.min(0.2, now - this.lastT)); this.lastT = now; this.it = 0;
    this.p0.copy(this.g.position); this.p0.y -= this.cur.yOff; this.p1.set(x, y, z); this.y0 = this.g.rotation.y; let d = yaw - this.y0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.y1 = this.y0 + d;
    if (this.gun) this.gun.visible = !!armed;
    if (st !== this.st || (this.fl & 10) !== this.fl0) {
      const wasUp = UPRIGHT[this.st], prev = this.st; this.st = st; this.fl0 = this.fl & 10;
      this.tgt = Object.assign({}, REST, POSE[st], UPRIGHT[st] && this.fl & 8 ? WORK : UPRIGHT[st] && this.fl & 2 ? LOW : null);
      if (wasUp && (st === 'd' || st === 'i')) this.buckle = 0.32;   // shot down: the knees go first, then the body falls
      // motion capture: shot down from his feet, he plays one of the recorded deaths instead (crouched: the crouching one); already
      // down when first seen, he lies in its last frame. Getting up again (arrested, revived) goes back to the hand-made poses.
      if (st === 'd' || st === 'i') { if (!this.death && MOCAP.on() && this.skin) this.death = this.kind === 'c' ? this.civDeath(prev) : { name: this.fl & 2 ? 'die_crouch' : DEATHS[((this.did | 0) * 7 + (this.deaths = (this.deaths || 0) + 1)) % DEATHS.length], t: wasUp ? 0 : 99 }; }
      else this.death = null;
      if (st === 'x') this.takenT = 0;
      if (this.death) { this.buckle = 0; this.tgt.lie = 0; this.tgt.yOff = 0; }
    }
  }
  update(dt) {
    const p = this.g.position, px = p.x, pz = p.z; this.it += dt; const a = Math.min(1.25, this.it / this.dur);
    p.x = this.p0.x + (this.p1.x - this.p0.x) * a; p.z = this.p0.z + (this.p1.z - this.p0.z) * a; const baseY = this.p0.y + (this.p1.y - this.p0.y) * Math.min(1, a); this.g.rotation.y = this.y0 + (this.y1 - this.y0) * Math.min(1, a);
    const moved = Math.hypot(p.x - px, p.z - pz); this.moved = moved; this.speed += (moved / Math.max(dt, 1e-3) - this.speed) * Math.min(1, dt * 8);
    // blend joints toward the pose for the current state (falling over is slower than raising a rifle)
    const c = this.cur, t = this.tgt, k = 1 - Math.exp(-9 * dt), kl = 1 - Math.exp(-5.5 * dt);
    for (const j in c) c[j] += (t[j] - c[j]) * (j === 'lie' || j === 'yOff' || j === 'drop' ? kl : k);
    // layered motion: a gait from the real ground velocity (forward, backward, sideways), turning steps, breathing, idle life, flinch, recoil
    const st = this.st, up = !!UPRIGHT[st], vx = (p.x - px) / Math.max(dt, 1e-3), vz = (p.z - pz) / Math.max(dt, 1e-3), fy = this.g.rotation.y, sf = Math.sin(fy), cf = Math.cos(fy);
    const vf = vx * sf + vz * cf, vs = vx * cf - vz * sf, vl = Math.hypot(vf, vs) || 1;
    this.fwd += ((up ? vf / vl : 1) - this.fwd) * Math.min(1, dt * 6); this.side += ((up ? vs / vl : 0) - this.side) * Math.min(1, dt * 6);
    // motion capture for the legs while upright and on his feet (not working on someone): his velocity in his own frame (x his left)
    this.mlx = up ? vs : 0; this.mlz = up ? vf : 0; this.mdt = dt;
    // only while he is moving: standing, the clips' rifle stance (body turned 55 degrees, feet planted wide) fought his upper body,
    // which faces ahead with the rifle low, so a suspect standing still keeps the hand-made stance (quest-store, 8 Dec)
    { const moving = Math.max(0, Math.min(1, (this.speed - 0.15) / 0.35)), want = MOCAP.on() && up && !(this.fl & 8) && this.st !== 'z' ? moving : 0; this.mw = (this.mw || 0) + (want - (this.mw || 0)) * Math.min(1, dt * 5); }
    const yawRate = (fy - (this.lastYaw ?? fy)) / Math.max(dt, 1e-3); this.lastYaw = fy;
    const turning = up && this.speed < 0.4 && Math.abs(yawRate) > 0.9, w = up ? Math.max(Math.min(1, this.speed / 1.3), turning ? 0.35 : 0) : 0, run = up ? Math.max(0, Math.min(1, (this.speed - 1.6) / 1.4)) : 0;
    const sideK = up ? Math.min(1, this.side * this.side * 1.3) : 0;   // sidestepping: shorter, quicker steps, so the feet never cross
    if (up) this.phase += moved * (2 * Math.PI / ((1.25 + 0.5 * run) * (1 - 0.45 * sideK))) + (turning ? Math.abs(yawRate) * dt * 1.6 : 0); this.idle += dt;
    const low = this.fl & 2 && up, ph = this.phase, A = (0.42 + 0.25 * run) * w * (low ? 0.75 : 1), F = turning ? 0.4 : this.fwd, Sd = turning ? 0 : this.side, still = up ? 1 - w : 0;
    const br = Math.sin(this.idle * 1.6) * 0.012, sway = up ? Math.sin(this.idle * (st === 'z' ? 3.1 : 0.55)) * (st === 'z' ? 0.09 : 0.02) * still : 0, hurt = st === 'i' ? Math.sin(this.idle * 2.2) * 0.1 : 0;
    this.flinch = Math.max(0, this.flinch - dt * 4); const fl = this.flinch * this.flinch, kick = this.flashT > 0 ? 0.07 : 0;
    // idle life: weight on one leg then the other, a look around now and then; a guard checks his weapon; hostages tremble and glance about
    // a suspect standing guard looks left and right over his shoulders with his head, holding each glance a moment
    { const gs = Math.sin(this.idle * 0.38 + this.phase * 0.2), want = (st === 'g' ? 0.95 : 0.35) * Math.sign(gs) * Math.min(1, Math.abs(gs) * 1.7) * still; this.hl = (this.hl || 0) + (want - (this.hl || 0)) * Math.min(1, dt * 2.5); }
    const shift = Math.sin(this.idle * 0.33) * still, look = (Math.sin(this.idle * 0.23) * Math.sin(this.idle * 0.071 + 1)) * 0.5 * still;
    const check = this.kind === 's' && st === 'g' && still > 0.8 ? Math.max(0, Math.sin(this.idle * 0.21 + this.phase0) - 0.8) * 5 : 0, scared = st === 'w' || st === 'y' ? Math.sin(this.idle * 13) * 0.012 + Math.sin(this.idle * 0.9) * 0.25 : 0;
    const [L, R] = this.legs;
    // feet on stairs and slopes: each foot finds its own ground; the body sinks to the lower one and the other leg folds
    let dL = 0, dR = 0;
    if (GROUND.y && up && Math.abs(c.lie) < 0.1) { const base = this.p0.y + (this.p1.y - this.p0.y) * Math.min(1, a), fo = 0.25 * Math.sin(ph) * F * w;
      const gy = (sx, f) => { const y = GROUND.y(p.x + cf * sx * 0.11 + sf * f, p.z - sf * sx * 0.11 + cf * f, base + 0.5); return y === null || !Number.isFinite(y) ? 0 : Math.max(-0.45, Math.min(0.45, y - base)); };
      dL = gy(-1, fo + 0.08); dR = gy(1, -fo + 0.08); }
    const sink = Math.min(0, dL, dR), fold = d => { const s2 = Math.max(0, Math.min(0.6, d - sink)); return Math.acos(1 - s2 / 0.88); };
    const aL = fold(dL), aR = fold(dR); this.footSink += (sink - this.footSink) * Math.min(1, dt * 10);
    L.hip.rotation.x = c.hl - A * Math.sin(ph) * F - aL - 0.08 * Math.max(0, shift); L.knee.rotation.x = c.kl + (0.25 + 0.75 * Math.max(0, Math.cos(ph))) * A * 1.5 + 2 * aL + 0.16 * Math.max(0, shift);
    R.hip.rotation.x = c.hr + A * Math.sin(ph) * F - aR - 0.08 * Math.max(0, -shift); R.knee.rotation.x = c.kr + (0.25 + 0.75 * Math.max(0, -Math.cos(ph))) * A * 1.5 + 2 * aR + 0.16 * Math.max(0, -shift);
    // sideways steps: each leg swings toward the way he is moving while its knee lifts the foot, and slides back planted, so the feet
    // step instead of gliding. (The old version swung both legs the same way, the swinging foot against the direction of travel.)
    // The stance widens a little so the trailing foot closes up to the leading one without crossing it.
    // The planted foot slides back at exactly his speed (linear, a quarter of a stride each side), the swing is eased.
    const Lc = (1.25 + 0.5 * run) * (1 - 0.45 * sideK), As = Sd * Lc / 3.5, wide = 0.09 * Math.abs(Sd) * w;
    const sideOf = p2 => { const u = ((p2 / (2 * Math.PI) + 0.25) % 1 + 1) % 1; if (u >= 0.5) return 1 - 4 * (u - 0.5); const t = u * 2; return -1 + 2 * t * t * (3 - 2 * t); };   // swing u 0..0.5, stance 0.5..1
    L.hip.rotation.z = As * sideOf(ph) - wide - 0.03 * shift; R.hip.rotation.z = As * sideOf(ph + Math.PI) + wide - 0.03 * shift;
    L.hip.rotation.x -= 0.45 * A * Math.abs(Sd) * Math.max(0, Math.cos(ph)); R.hip.rotation.x -= 0.45 * A * Math.abs(Sd) * Math.max(0, -Math.cos(ph));   // the hip flexes as the knee lifts, keeping the foot under him
    this.body.position.y = c.drop - Math.abs(Math.sin(ph)) * 0.035 * w - 0.02 * w + this.footSink; this.body.position.x = 0.025 * shift; this.body.rotation.z = sway + 0.03 * shift;
    this.upper.rotation.set(c.spine + 0.07 * w * Math.max(0, F) - 0.04 * w * Math.max(0, -F) + 0.12 * run + br + fl * 0.25, Math.sin(ph) * 0.07 * w + fl * 0.4 + look + scared * 0.6 + check * 0.25, -Math.sin(ph) * 0.03 * w - sway + scared * 0.05);
    const [la, ra] = this.arms, bob = Math.sin(ph * 2) * 0.04 * w;
    la.sh.rotation.set(c.slx + bob + br + hurt - kick, 0, c.slz); la.el.rotation.x = c.el; ra.sh.rotation.set(c.srx + bob + br - kick - check * 0.5, 0, c.srz); ra.el.rotation.x = c.er - kick - check * 0.4;
    // the support hand on the handguard, like the squad's: the left arm reaches (two-bone) for the rifle's fore grip wherever the
    // right arm points it (low ready on his beat, shouldered in a fight). Not while reloading, working on someone or stunned.
    this.hold = !!(up && this.fl & 1 && this.gun && this.gun.userData.kind === 'rifle'); this.support = this.hold && st !== 'z' && !(this.fl & 12);
    if (this.skin) { const r = this.skin.role; if (!this.support) this.skin.str[r.fore.L] = this.skin.str[r.hand.L] = 1; if (!this.hold) this.skin.str[r.fore.R] = this.skin.str[r.hand.R] = 1; }
    if (this.support && !this.skin) this.supportHand(la, ra);
    // changing magazines: the off hand goes to the magazine, down to the belt, back up, back to the handguard
    if (this.fl & 4 && up) { this.rlT += dt; const u = (this.rlT % 2.4) / 2.4, e2 = v => v * v * (3 - 2 * v), MW = [-1.15, -1.7], BELT = [-0.15, -0.35], k0 = [c.slx, c.el];
      const at2 = u < 0.25 ? lerp2(k0, MW, e2(u / 0.25)) : u < 0.5 ? lerp2(MW, BELT, e2((u - 0.25) / 0.25)) : u < 0.75 ? lerp2(BELT, MW, e2((u - 0.5) / 0.25)) : lerp2(MW, k0, e2((u - 0.75) / 0.25));
      la.sh.rotation.x = at2[0]; la.el.rotation.x = at2[1]; ra.sh.rotation.x += 0.25; } else this.rlT = 0;
    if (this.fl & 8 && up) { const wk = Math.sin(this.idle * 7) * 0.12; la.sh.rotation.x += wk; ra.sh.rotation.x -= wk; }   // working on someone: hands busy
    if ((st === 'd' || st === 'i') && !this.death && MOCAP.on() && this.skin) { this.death = { name: DEATHS[((this.did | 0) * 7) % DEATHS.length], t: 99 }; this.tgt.lie = 0; this.tgt.yOff = 0; }
    if (this.death) { this.death.t += dt; this.buckle = 0; c.lie += (0 - c.lie) * Math.min(1, dt * 20); c.yOff += (0 - c.yOff) * Math.min(1, dt * 20); }
    this.ragTick();
    if (this.buckle > 0) { this.buckle -= dt; c.lie *= 0.6; c.kl += (1.3 - c.kl) * Math.min(1, dt * 14); c.kr += (1.1 - c.kr) * Math.min(1, dt * 14); c.drop += (-0.35 - c.drop) * Math.min(1, dt * 12); }
    this.g.rotation.x = c.lie; p.y = baseY + c.yOff; const lying = Math.abs(c.lie) / HP, off = -0.8 * lying * Math.sign(c.lie || 1);   // a fallen body's shadow lies under the body, not at its feet
    this.blob.position.set(p.x + Math.sin(this.g.rotation.y) * off, baseY + 0.024, p.z + Math.cos(this.g.rotation.y) * off);
    if (this.death && this.skin) { const h = this.skin.hipsOff, sy = Math.sin(this.g.rotation.y), cy = Math.cos(this.g.rotation.y), k = Math.min(1, this.death.t / 1.2);
      this.blob.position.set(p.x + (h.x * cy + h.z * sy) * 0.7, baseY + 0.024, p.z + (-h.x * sy + h.z * cy) * 0.7); this.blob.scale.set(1 + 0.3 * k, 1, 1 + 0.9 * k); } this.blob.scale.set(1 + lying * 0.3, 1, 1 + lying * 0.9); this.blob.rotation.y = this.g.rotation.y;
    if (this.gun) { if (this.flashT > 0) this.flashT -= dt; this.gun.userData.flash.visible = this.flashT > 0; }
    this.hostageAnim(dt);
    if (this.skin) { try { this.poseSkin(false); } catch (e) { console.error('character pose failed', e); this.skin.dispose(); this.skin = null; this.g.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) o.visible = true; }); } }
  }
  // On the model, like the squad: the rifle is placed against the right shoulder and pointed where the chest faces (level in a fight,
  // muzzle lowered when alert, low ready on his beat), then each arm reaches for it with a two-bone solve on the model's own arm:
  // the right hand on the pistol grip, the left on the handguard (not while changing magazines, working on someone or stunned).
  // Arms a little short for the reach stretch, up to 30 %.
  gunToHand(sk, r) {   // not held (lying, kneeling): the rifle stays where it sat in the right hand
    const hi = r.hand.R, H = this.gunHand, gun = this.gun;
    gun.quaternion.copy(sk.gq[hi]).multiply(H.q); gun.position.copy(H.p).multiplyScalar(sk.sc[hi]).applyQuaternion(sk.gq[hi]).add(sk.gp[hi]); gun.scale.setScalar(1); gun.updateMatrix();
  }
  holdRifle(sk, r, W) {
    const gun = this.gun, U = this.HU || (this.HU = (() => {
      const P = sk.restP, arm = S => { const [L1, L2] = sk.len(S); return { S, L1, L2, up0: P[r.fore[S]].clone().sub(P[r.up[S]]).normalize(), fo0: P[r.hand[S]].clone().sub(P[r.fore[S]]).normalize(),
        pole: new THREE.Vector3(S === 'L' ? 0.55 : -0.6, -0.7, S === 'L' ? -0.45 : -0.2).normalize(), T: new THREE.Vector3(), el: new THREE.Vector3(), q: new THREE.Quaternion(), qf: new THREE.Quaternion(), k: 1 }; };
      return { L: arm('L'), R: arm('R'), pole0: new THREE.Vector3(0, 0, -1), a: new THREE.Vector3(), b: new THREE.Vector3(), f: new THREE.Vector3(), up: new THREE.Vector3(), rt: new THREE.Vector3(), m: new THREE.Matrix4(), qa: new THREE.Quaternion(), qb: new THREE.Quaternion(),
        grip: new THREE.Vector3(0, -0.06, 0.035), fore: new THREE.Vector3(0, -0.035, -0.15), butt: new THREE.Vector3(0, 0.035, 0.285) };
    })());
    // where the chest faces, and the muzzle's drop for the state
    const st = this.st, aim = st === 'c' || st === 'h', pitch = aim ? -0.04 : st === 'a' ? -0.3 : -0.55, low = aim ? 0 : st === 'a' ? 0.05 : 0.12, across = aim ? 0.04 : st === 'a' ? 0.25 : 0.45;   // across: the muzzle turned in across the body
    U.f.set(0, 0, 1).applyQuaternion(this.D.u); U.f.y = 0; U.f.normalize().applyAxisAngle(UPY, across); U.rt.set(-U.f.z, 0, U.f.x);   // rt: the model's right (-x when facing +z)
    U.f.applyAxisAngle(U.rt, pitch).normalize(); U.up.crossVectors(U.rt, U.f).normalize();
    // the gun's frame: its -z along f, +y up; the butt in the right shoulder pocket (in from the shoulder, a little forward and down)
    U.qa.setFromRotationMatrix(U.m.makeBasis(U.rt, U.up, U.a.copy(U.f).negate()));
    const sh = sk.gp[r.up.R]; U.b.copy(sh).addScaledVector(U.rt, -0.07).addScaledVector(U.f, 0.06).add(_v2.set(0, -0.05 - low, 0));
    gun.quaternion.copy(U.qa); gun.position.copy(U.b).sub(_v2.copy(U.butt).applyQuaternion(U.qa)); gun.scale.setScalar(1); gun.updateMatrix();
    for (const A of this.support ? [U.R, U.L] : [U.R]) {
      const S = A.S; A.T.copy(S === 'R' ? U.grip : U.fore).applyMatrix4(gun.matrix); A.T.addScaledVector(_v2.copy(A.T).sub(sk.gp[r.up[S]]).normalize(), -0.06);   // the wrist, a palm short of the grip
      const d = A.T.distanceTo(sk.gp[r.up[S]]); A.k = Math.min(1.3, Math.max(1, d / (A.L1 + A.L2 - 0.01))); sk.str[r.fore[S]] = sk.str[r.hand[S]] = A.k;
      W.set(r.up[S], gp => { const L1 = A.L1 * A.k, L2 = A.L2 * A.k, dd = U.a.copy(A.T).sub(gp), len = Math.max(0.02, dd.length()); dd.multiplyScalar(1 / len);
        const l = Math.min(len, L1 + L2 - 0.002), along = (L1 * L1 - L2 * L2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
        U.b.copy(A.pole).addScaledVector(dd, -A.pole.dot(dd)).normalize(); A.el.copy(gp).addScaledVector(dd, along).addScaledVector(U.b, h);
        return A.q.copy(align2(A.up0, U.pole0, U.a.copy(A.el).sub(gp), A.pole)).multiply(sk.restQ[r.up[S]]); });
      W.set(r.fore[S], gp => A.qf.copy(align2(A.fo0, U.pole0, U.a.copy(A.T).sub(gp), A.pole)).multiply(sk.restQ[r.fore[S]]));
      W.set(r.hand[S], (gp, PQ) => _q1.copy(PQ).multiply(_q2.copy(sk.restQ[r.fore[S]]).invert()).multiply(sk.restQ[r.hand[S]]));   // the hand straight on from the forearm
    }
    sk.solve(W);
  }
  supportHand(la, ra) {
    ra.sh.updateMatrix(); ra.el.updateMatrix();
    const T = _v1.copy(this.gun.userData.fore).applyMatrix4(GUN_ON_ARM).applyMatrix4(ra.el.matrix).applyMatrix4(ra.sh.matrix);   // the fore grip, in the torso's frame
    const S = la.sh.position, L1 = 0.3, L2 = 0.29, dv = _v2.copy(T).sub(S), d = Math.min(L1 + L2 - 0.005, Math.max(Math.abs(L1 - L2) + 0.02, dv.length()));
    const e = -(Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)))));   // elbow bend (negative: the forearm comes forward)
    la.el.rotation.set(e, 0, 0);
    const h = _v3.set(0, -L1 - L2 * Math.cos(e), -L2 * Math.sin(e)).normalize();   // where the hand points from the shoulder with that bend, arm hanging
    la.sh.quaternion.setFromUnitVectors(h, dv.normalize());   // swing the whole arm onto the grip (the elbow stays low and out)
  }
  muzzle(out) { return out.set(this.g.position.x + Math.sin(this.g.rotation.y) * 0.6, this.g.position.y + 1.35, this.g.position.z + Math.cos(this.g.rotation.y) * 0.6); }
}
// Joint angles per state. h = hip, k = knee, s?x/s?z = shoulder swing / spread, e = elbow, l / r = left / right.
const REST = { hl: 0, hr: 0, kl: 0, kr: 0, slx: 0, slz: 0, srx: 0, srz: 0, el: 0, er: 0, spine: 0, drop: 0, lie: 0, yOff: 0 };
const UPRIGHT = { g: 1, a: 1, c: 1, z: 1, h: 1 };
const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
const LOW = { hl: -0.55, hr: -0.5, kl: 1.0, kr: 0.95, drop: -0.22, spine: 0.28 };   // moving crouched: bent knees, leaning in
const WORK = { hl: -0.2, hr: -1.3, kl: 1.9, kr: 1.4, drop: -0.42, spine: 0.55, slx: -1.1, srx: -0.9, el: -0.3, er: -0.4, slz: 0.2, srz: -0.2 };   // kneeling over someone, hands on them
const KN = { kl: 1.65, kr: 1.65, drop: -0.42 }, UPH = { slx: -2.6, srx: -2.6, el: -0.5, er: -0.5, slz: -0.3, srz: 0.3 }, BACK = { slx: 0.55, srx: 0.55, el: 0.4, er: 0.4, slz: 0.25, srz: -0.25 };
const POSE = {
  g: { srx: -0.15, er: -0.8, slx: -0.7, slz: 0.45, el: -0.5, spine: 0.03 },   // on guard / on his beat: low ready, both hands on the rifle, muzzle down ahead
  a: { srx: -0.5, er: -1.0, slx: -1.05, slz: 0.5, el: -0.75, spine: 0.06 },
  c: { srx: -1.05, er: -0.55, slx: -1.3, slz: 0.5, el: -0.35, spine: 0.1, kl: 0.12, kr: 0.12, hl: -0.1, hr: 0.14, drop: -0.02 },
  h: { srx: -0.9, er: -0.75, slx: -1.2, slz: 0.5, el: -0.45, spine: 0.3, hl: -1.25, hr: -1.25, kl: 2.0, kr: 2.0, drop: -0.4 },   // crouched behind cover
  z: { slx: -2.15, srx: -2.0, el: -2.0, er: -1.9, slz: 0.2, srz: -0.2, spine: 0.4, kl: 0.25, kr: 0.2, drop: -0.04 },      // stunned: hands to the face
  x: Object.assign({}, UPH, { spine: 0.14, drop: -0.06 }),   // held as a shield: hands up, stooped
  s: UPH, k: Object.assign({}, UPH, KN), y: Object.assign({}, UPH, KN), u: Object.assign({}, BACK, KN), w: Object.assign({ slx: -2.3, srx: -2.3, el: -1.7, er: -1.7, spine: 0.55 }, KN),
  d: { lie: -HP, yOff: 0.15, slx: -0.2, slz: -0.7, srx: -0.3, srz: 0.5, kl: 0.2, kr: 0.5, hr: -0.25 }, i: { lie: -HP, yOff: 0.15, slx: -0.5, slz: -0.6, srx: -0.2, srz: 0.4, kl: 0.6, hl: -0.4, kr: 0.15 }, j: Object.assign({ lie: HP, yOff: 0.15 }, BACK),
};
if (typeof window !== 'undefined') window.__POSE = POSE;   // (tests tune the stances live)

// ---------- officer body: vest, belt, holders, legs, and arms that reach to the hands ----------
// Offsets are from the head, with -z forward. These are also the grab zones used by the game.
export const HAND_BACK = [0.85, 0.5, -0.1], HAND_KN = [0.018, -0.012, -0.01];   // back-of-hand direction and knuckle point in the controller's frame (x mirrored for the left hand)
export const SELF_BACK = { d: 0.02, tilt: 0.25, wide: 7 / 6, up: 0, gear: 0, gup: 0 };   // up / gear: BODY FIT height offset, all vest and belt gear forward   // up: BODY FIT height offset   // your own body sits this far behind your eyes, and is this much broader and deeper
// Looking down, real eyes swing forward over the chest; the body here follows the eyes, so it is pushed back by up to
// SELF_BACK.tilt more as the head tilts down: you see your chest and gear, not the tops of your shoulders and the collar.
// goggles of the squad and other players: down when the power is out (the game sets GOG.night), flipped up otherwise
export const GOG = { night: false };
export const RIG = { pistol: [0.24, -0.72, 0.02], rifle: [0.0, -0.76, -0.2], pouch: [-0.2, -0.62, -0.16], radio: [-0.13, -0.3, -0.1], flash: [0.155, -0.62, -0.1], smoke: [0.04, -0.62, -0.11] };
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qPi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), _eul = new THREE.Euler(), _ax = new THREE.Vector3(1, 0, 0), _kneeFwd = new THREE.Vector3(0, 0, 1), GRIP = { i: 0.7, g: 0.8, t: 0.5 };
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), GUN_ON_ARM = new THREE.Matrix4().compose(new THREE.Vector3(0, -0.3, 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI)), new THREE.Vector3(1, 1, 1));   // where a suspect's rifle sits on his right forearm (the stick rig)
const UPY = new THREE.Vector3(0, 1, 0), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3(), a4 = new THREE.Vector3();
let torsoGeo = null, legGeo = null, gloveGeo = null, limbGeo = null, TORSO = null, gearParts = null, gearG = null;
const NADE_COLS = [0x5a6048, 0x9aa0a8, 0x6a6e72, 0xd8d8d8], isVestNade = p => NADE_COLS.includes(p[1]) && [0.125, 0.185, 0.04].includes(p[2]);   // the built-in vest grenades, replaced by the M84/M18 models
const gearGeo = () => gearG || (gearG = merge(gearParts.filter(p => !(p[3] === -0.15 && p[4] === -0.2) && !(HQ && isVestNade(p))).map(p => { const q = p.slice(); q[4] -= 0.04; return q; }), 'cloth').geometry);   // minus the radio antenna: on your own vest it sat 15 cm under your eyes and showed as a black pole in front of you   // pouches, radio, holster, grenades on the squad model's vest
// ---------- articulated glove: palm plus four fingers of three joints and a thumb, curled by a pose { i: index, g: other fingers, t: thumb } ----------
// Local frame matches the controller grip: back of the hand up (+y), fingers forward (-z), thumb on the left for a right hand (mirrored for the left).
const FINGERS = [[-0.027, [0.04, 0.024, 0.02], 0.0085, 0.06], [-0.009, [0.044, 0.027, 0.021], 0.0088, 0.01], [0.009, [0.041, 0.025, 0.02], 0.0082, -0.04], [0.026, [0.032, 0.019, 0.017], 0.0073, -0.11]];
const _q4 = new THREE.Quaternion();
const CURL = [[1.25, 1.5, 0.95], [1.4, 1.65, 1.05]], TH_SIGN = -1, ARM_STRETCH = 1.75;   // ARM_STRETCH: the most an arm lengthens to reach the hand. TH_SIGN: with sgn (R +1, L -1), turns the thumb toward the palm
function makeHand(sx) {
  const GL = 0x17191c, mat = sheen({ color: GL }, 'cloth'), g = new THREE.Group(); g.scale.x = sx;   // matte glove fabric
  g.add(new THREE.Mesh(merge([[BOX(0.08, 0.03, 0.086), GL, 0, -0.012, 0.031], [BOX(0.074, 0.04, 0.05), 0x1b2230, 0, -0.012, 0.1], [BOX(0.058, 0.006, 0.05), 0x2a2d33, 0, 0.0045, 0.028], [BOX(0.07, 0.012, 0.014), 0x24272c, 0, -0.002, -0.009]], 'cloth').geometry, vertexSheen('cloth')));
  const seg = (parent, r, len, z) => { const j = new THREE.Group(); j.position.z = z; j.add(new THREE.Mesh(G(`f${r},${len}`, () => { const c = new THREE.CapsuleGeometry(r, Math.max(0.002, len - r * 1.4), 2, 7); c.rotateX(HP); c.translate(0, 0, -len / 2); return c; }), mat)); parent.add(j); return j; };
  const chain = (base, lens, r) => { const js = []; let par = base; lens.forEach((len, k) => { par = seg(par, r, len, k ? -lens[k - 1] : 0); js.push(par); }); return js; };
  const fingers = FINGERS.map(([x, lens, r, splay]) => { const b = new THREE.Group(); b.position.set(x, -0.013, -0.012); b.rotation.y = splay; g.add(b); return chain(b, lens, r); });
  const tb = new THREE.Group(); tb.rotation.order = 'YXZ'; tb.position.set(-0.035, -0.024, 0.032); tb.rotation.set(-0.3, 0.8, 0.55); g.add(tb);
  g.userData = { fingers, thumb: chain(tb, [0.032, 0.027, 0.022], 0.0095), tb, cur: { i: 0.2, g: 0.2, t: 0.1 } };
  return g;
}
function poseHand(hand, want, dt) {
  const u = hand.userData, c = u.cur, k = Math.min(1, dt * 22);
  c.i += (want.i - c.i) * k; c.g += (want.g - c.g) * k; c.t += (want.t - c.t) * k;
  u.fingers.forEach((js, f) => { const a = f ? CURL[1] : CURL[0], v = f ? c.g : c.i; for (let j = 0; j < 3; j++) js[j].rotation.x = -v * a[j]; });
  u.tb.rotation.y = 0.8 - c.t * 0.35; u.thumb[0].rotation.x = -c.t * 0.35; u.thumb[1].rotation.x = -c.t * 0.75; u.thumb[2].rotation.x = -c.t * 0.65;
}

export class Body {
  constructor(detailed = false) {
    const NAVY = 0x1b2230, VEST = 0x15181d, WEB = 0x23272e;
    if (!torsoGeo) {
      torsoGeo = merge(TORSO = [
        [BOX(0.4, 0.56, 0.2), NAVY, 0, -0.52, 0.08], [BOX(0.35, 0.42, 0.25), VEST, 0, -0.47, 0.08], [BOX(0.07, 0.08, 0.22), VEST, -0.13, -0.25, 0.08], [BOX(0.07, 0.08, 0.22), VEST, 0.13, -0.25, 0.08],
        [BOX(0.2, 0.05, 0.006), 0xc9ccd2, 0, -0.34, -0.047], [BOX(0.2, 0.05, 0.006), 0xc9ccd2, 0, -0.34, 0.207], [BOX(0.11, 0.1, 0.11), NAVY, -0.24, -0.27, 0.08], [BOX(0.11, 0.1, 0.11), NAVY, 0.24, -0.27, 0.08],
        [BOX(0.43, 0.06, 0.27), WEB, 0, -0.76, 0.08],
        [BOX(0.06, 0.13, 0.045), WEB, -0.27, -0.64, -0.07], [BOX(0.06, 0.13, 0.045), WEB, -0.2, -0.64, -0.075], [BOX(0.06, 0.13, 0.045), WEB, -0.13, -0.64, -0.075], [BOX(0.028, 0.03, 0.05), 0x2a2c2f, -0.27, -0.565, -0.07], [BOX(0.028, 0.03, 0.05), 0x2a2c2f, -0.2, -0.565, -0.075], [BOX(0.028, 0.03, 0.05), 0x2a2c2f, -0.13, -0.565, -0.075],
        [BOX(0.06, 0.11, 0.04), 0x0e0f11, -0.13, -0.3, -0.065], [CYL(0.006, 0.12), 0x0e0f11, -0.15, -0.2, -0.065], [BOX(0.02, 0.02, 0.008), 0x30d060, -0.115, -0.265, -0.087],
        [BOX(0.07, 0.17, 0.11), 0x0e0f11, 0.245, -0.78, 0.04],
        [CYL(0.022, 0.09), 0x5a6048, 0.125, -0.64, -0.075], [CYL(0.022, 0.09), 0x5a6048, 0.185, -0.64, -0.07], [CYL(0.018, 0.02), 0x9aa0a8, 0.125, -0.585, -0.075], [CYL(0.018, 0.02), 0x9aa0a8, 0.185, -0.585, -0.07], [BOX(0.13, 0.05, 0.02), WEB, 0.155, -0.655, -0.095],
        [CYL(0.027, 0.1), 0x6a6e72, 0.04, -0.64, -0.08], [CYL(0.027, 0.016), 0xd8d8d8, 0.04, -0.61, -0.08], [BOX(0.07, 0.05, 0.02), WEB, 0.04, -0.66, -0.105],
      ], 'cloth').geometry;
      legGeo = merge([[CAP(0.085, 0.72), NAVY, -0.1, -1.2, 0.08], [CAP(0.085, 0.72), NAVY, 0.1, -1.2, 0.08], [BOX(0.11, 0.1, 0.28), 0x0e0f11, -0.1, -1.62, 0.04], [BOX(0.11, 0.1, 0.28), 0x0e0f11, 0.1, -1.62, 0.04]], 'cloth').geometry;
      gloveGeo = merge([[BOX(0.085, 0.034, 0.105), 0x121315, 0, -0.012, 0.035], [BOX(0.08, 0.028, 0.05), 0x1c1e22, 0, -0.012, -0.035], [BOX(0.028, 0.028, 0.06), 0x121315, 0, 0.005, 0.0, 0, 0.7], [BOX(0.075, 0.04, 0.05), 0x1b2230, 0, -0.012, 0.11]], 'plastic').geometry;
      limbGeo = new THREE.CylinderGeometry(0.036, 0.045, 1, 8);
      gearParts = TORSO.slice(9);
    }
    const g = this.g = new THREE.Group(), cloth = vertexSheen('cloth');
    this.torso = new THREE.Mesh(torsoGeo, cloth); this.legs = new THREE.Mesh(legGeo, cloth); g.add(this.torso, this.legs);
    const sleeve = sheen({ color: NAVY }, 'cloth');
    // your own hands get articulated fingers; teammates far away keep the cheap one-piece glove
    this.arms = [-1, 1].map(sx => { const up = new THREE.Mesh(limbGeo, sleeve), fore = new THREE.Mesh(limbGeo, sleeve), glove = detailed ? makeHand(sx) : new THREE.Mesh(gloveGeo, vertexSheen('plastic')); if (!detailed) glove.scale.x = sx; g.add(up, fore, glove); return { sx, up, fore, glove }; });
    this.detailed = detailed; this.lastT = performance.now();
    this.blob = makeBlob(0.42); g.add(this.blob); this.torso.receiveShadow = this.legs.receiveShadow = true;
    this.team = 'swat'; this.skinGen = 0;
    this.G = { ph: Math.random() * 6, vx: 0, vz: 0, spd: 0, last: null, lastYaw: null, lag: 0, step: 0, idle: Math.random() * 9, fall: 0, kick: 0, sink: 0, feet: [new THREE.Vector3(), new THREE.Vector3()] };
    if (CHARS_ON) loadChar('swat').then(t => this.attachSkin(t)).catch(e => console.warn('officer model not loaded', e));
  }
  // goggles down (night vision on) or flipped up onto the helmet, swinging over about half a second
  goggles(down, dt) { const G = this.gog; if (!G) return; G.want = down ? 0 : 1; if (G.a === G.want) return; G.a = G.want > G.a ? Math.min(G.want, G.a + dt * 2.2) : Math.max(G.want, G.a - dt * 2.2);
    const e = G.a * G.a * (3 - 2 * G.a); G.piv.quaternion.setFromAxisAngle(G.axis, e * 1.4); G.piv.position.copy(G.h0).addScaledVector(G.back, e); }
  // PvP: a terrorist player wears the terrorist model. Swaps the skinned model; the vest gear and the arm solve stay.
  setTeam(team) {
    team = team === 'tango' ? 'tango' : 'swat'; if (team === this.team) return; this.team = team; const gen = ++this.skinGen;
    if (!CHARS_ON) return;
    loadChar(team === 'tango' ? 'gunman' : 'swat').then(t => { if (gen !== this.skinGen) return; if (this.skin) { try { this.skin.dispose(); } catch (e) { } this.skin = null; } if (this.holder) { this.g.remove(this.holder); this.holder = null; } this.attachSkin(t); }).catch(e => console.warn('team model not loaded', e));
  }
  // The squad model: placed under the headset, arms solved to the controllers, legs bent when you crouch. Only the vest gear stays from the built-in body.
  attachSkin(tpl) {
    const holder = this.holder = new THREE.Group(); holder.rotation.order = 'YXZ'; this.g.add(holder); holder.updateMatrixWorld(true);
    const sk = this.skin = new Skin(tpl, holder), r = sk.role, P = sk.restP;
    this.torso.geometry = gearGeo(); this.legs.visible = false;
    // the vest's two flashbangs and smoke: the same M84 / M18 models you throw (gear is shifted 4 cm back, see gearGeo)
    if (HQ && !this.vestNades) { this.vestNades = true; loadNades().then(N => { for (const [k, x, z] of [['flash', 0.125, -0.075], ['flash', 0.185, -0.07], ['smoke', 0.04, -0.08]]) { const d = N[k]; if (!d) continue;
      const m = new THREE.Mesh(d.geo, d.mat); m.position.set(x, -0.62, z - 0.04); this.torso.add(m); } }).catch(e => console.warn('vest grenades not loaded', e)); } for (const a of this.arms) { a.up.visible = a.fore.visible = a.glove.visible = false; a.off = true; }
    const hp = P[r.head]; this.eye = new THREE.Vector3(hp.x, hp.y + 0.1, hp.z + 0.1);
    // night-vision goggles: the model has them always down. They become a rigid piece on the head bone, hinged at the helmet mount,
    // so they can flip up onto the helmet when not in use (goggles(), called each frame by the game).
    this.gog = null; sk.wrap.updateMatrixWorld(true);
    let gm = null; sk.wrap.traverse(o => { if (!gm && o.isSkinnedMesh && o.material.name === 'night_vis_goggles') gm = o; });
    if (gm && gm.skeleton.bones.includes(sk.bones[r.head])) { const o = gm;
      const hb = o.skeleton.bones.indexOf(sk.bones[r.head]);
      const geo = o.geometry.clone(); geo.deleteAttribute('skinIndex'); geo.deleteAttribute('skinWeight');
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[hb], o.bindMatrix)); geo.computeBoundingBox();
      const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3());
      // the goggles hang in front of the face: the hinge is their top edge on the helmet side; they swing up about the head's side axis
      const toward = new THREE.Vector3(c.x, 0, c.z); const fwdZ = Math.abs(c.z) >= Math.abs(c.x) ? Math.sign(c.z) || 1 : 0, fwdX = fwdZ ? 0 : Math.sign(c.x);
      const hinge = new THREE.Vector3(fwdX ? (fwdX > 0 ? bb.min.x : bb.max.x) : c.x, bb.max.y, fwdZ ? (fwdZ > 0 ? bb.min.z : bb.max.z) : c.z);
      geo.translate(-hinge.x, -hinge.y, -hinge.z);
      const piv = new THREE.Group(); piv.position.copy(hinge); sk.bones[r.head].add(piv);
      const m = new THREE.Mesh(geo, o.material); m.castShadow = o.castShadow; piv.add(m); o.visible = false; o.parent.remove(o);
      const axis = fwdZ ? new THREE.Vector3(fwdZ > 0 ? -1 : 1, 0, 0) : new THREE.Vector3(0, 0, fwdX > 0 ? 1 : -1);   // positive turn = front edge up
      const size = bb.getSize(new THREE.Vector3()), back = new THREE.Vector3(-fwdX, 0, -fwdZ).multiplyScalar(0.6 * (fwdZ ? size.z : size.x));   // flipped up, they tuck back against the helmet
      this.gog = { piv, axis, a: 0, want: 0, h0: hinge.clone(), back: back.add(new THREE.Vector3(0, -0.22 * size.y, 0)) };
    }
    if (this.detailed) { sk.bones[r.neck].scale.setScalar(0.001); sk.wrap.traverse(o => { if (o.isMesh && /glass/.test(o.material.name)) o.visible = false; }); }   // your own head and goggles would fill the view
    this.W = new Map(); this.H = {};
    // quest-store: the squad model's rest pose has its torso twisted: the left shoulder sits 9 cm further forward (and 4 cm lower)
    // than the right. With both hands out in front, the left arm then ran close past your face and the near plane of the headset's
    // view cut through the sleeve. The collarbones are turned once so both shoulders sit level and side by side.
    this.clav = [];
    if (r.up) { const L = P[r.up.L], R = P[r.up.R], ax = (L.x - R.x) / 2, ay = (L.y + R.y) / 2, az = (L.z + R.z) / 2;
      for (const [S, x] of [['L', ax], ['R', -ax]]) { const c = sk.par[r.up[S]]; if (c < 0) continue;
        const a = P[r.up[S]].clone().sub(P[c]).normalize(), t = new THREE.Vector3(x, ay, az).sub(P[c]).normalize(); this.clav.push([c, new THREE.Quaternion().setFromUnitVectors(a, t)]); } }
    for (const S of ['L', 'R']) {   // hand frame at rest: knuckle direction and back of the hand
      const h = P[r.hand[S]], f = r.fingers ? P[r.fingers[S][1][0]].clone().sub(h) : P[r.hand[S]].clone().sub(P[r.fore[S]]), t = r.thumb ? P[r.thumb[S][0]].clone().sub(h) : new THREE.Vector3(0, 0, 1);
      const b = S === 'R' ? new THREE.Vector3().crossVectors(f, t) : new THREE.Vector3().crossVectors(t, f); b.normalize(); const palm = f.length(); f.normalize();
      const curlAxis = new THREE.Vector3().crossVectors(b, f).normalize();
      // each joint bends about its own axis: across its segment, in the plane of the back of the hand. One shared axis (taken from
      // the middle finger) made the splayed index and little fingers and the thumb fold sideways, which looked broken.
      const jointAxes = ch => ch.map((i, k) => { const nx = ch[k + 1] ?? null, pv = ch[k - 1] ?? null, d = nx !== null ? P[nx].clone().sub(P[i]) : pv !== null ? P[i].clone().sub(P[pv]) : f.clone();
        const ax = new THREE.Vector3().crossVectors(b, d); if (ax.lengthSq() < 1e-10) ax.copy(curlAxis); ax.normalize(); return { i, ax: ax.applyQuaternion(sk.restQ[i].clone().invert()) }; });
      const fingers = r.fingers ? r.fingers[S].map(jointAxes) : [];
      // quest-store: index and middle fingers are posed from the hand's own frame, not as extra bend on top of the model's rest pose.
      // The squad model rests with its fingers already bent, and differently on each hand, so added bend over-curled the right
      // hand's fingers downward. sp: the finger's straight direction at rest (its rest splay kept, its rest bend taken out).
      // The finger frame uses the knuckle line (index base to middle base) for the back of the hand: the thumb-based one is ~36 deg
      // off on this model, which left a 'straight' finger bent backwards (fingers looked twisted on an open hand).
      const latK = r.fingers ? P[r.fingers[S][0][0]].clone().sub(P[r.fingers[S][1][0]]) : new THREE.Vector3().crossVectors(b, f), bK = S === 'R' ? f.clone().cross(latK) : latK.clone().cross(f);
      bK.addScaledVector(f, -bK.dot(f)).normalize(); if (bK.dot(b) < 0) bK.negate();
      const lat0 = new THREE.Vector3().crossVectors(bK, f).normalize();
      // the thumb likewise, from the hand's frame (both hands the same, mirrored): out to the index side, a little toward the palm,
      // and it wraps by turning about the hand's length axis toward the palm
      const latT = latK.clone().addScaledVector(f, -latK.dot(f)).addScaledVector(bK, -latK.dot(bK)).normalize();
      const jd = i => { const nx = sk.par.indexOf(i); return (nx >= 0 ? P[nx].clone().sub(P[i]) : P[i].clone().sub(P[sk.par[i]])).normalize(); };
      const thumbAbs = r.thumb ? { base: f.clone().multiplyScalar(0.5).addScaledVector(latT, 0.78).addScaledVector(bK, -0.3).normalize(), ax: f.clone(), sgn: S === 'R' ? 1 : -1, joints: r.thumb[S].map(i => ({ i, d: jd(i) })) } : null;
      const fingersAbs = r.fingers ? [...r.fingers[S], ...(r.rest ? r.rest[S] : [])].map(ch => {
        const d0 = P[ch[1]].clone().sub(P[ch[0]]).normalize(), sp = f.clone().multiplyScalar(d0.dot(f)).addScaledVector(lat0, d0.dot(lat0)).normalize();
        return { sp, bK, ax: new THREE.Vector3().crossVectors(bK, sp).normalize(), joints: ch.map(i => { const nx = sk.par.indexOf(i), d = (nx >= 0 ? P[nx].clone().sub(P[i]) : P[i].clone().sub(P[sk.par[i]])).normalize(); return { i, d }; }) };
      }) : [];
      const thumb = r.thumb ? jointAxes(r.thumb[S]) : [];
      const [L1, L2] = sk.len(S), up = P[r.fore[S]].clone().sub(P[r.up[S]]).normalize(), fo = P[r.hand[S]].clone().sub(P[r.fore[S]]).normalize();
      this.H[S] = { f0: f, b0: b, bK, thumbAbs, b1: new THREE.Vector3(), fingersAbs, palm, fingers, thumb, L1, L2, up0: up, fo0: fo, pole0: new THREE.Vector3(0, 0, -1), cur: { i: 0.6, g: 0.7, t: 0.5 }, wq: new THREE.Quaternion(), wp: new THREE.Vector3(), el: new THREE.Vector3(), pole: new THREE.Vector3(), on: false };
    }
    for (const S of ['L', 'R']) { const th = P[r.thigh[S]], sh = P[r.shin[S]], ft = P[r.foot[S]]; this.H['leg' + S] = { L1: th.distanceTo(sh), L2: sh.distanceTo(ft), d0: sh.clone().sub(th).normalize(), s0: ft.clone().sub(sh).normalize(), foot: ft.clone(), ft: ft.clone(), knee: new THREE.Vector3() }; }
    // feet point where the body faces (a little toe-out, as people stand), whatever angle the model's feet had at rest. Left to follow
    // the shin, the squad's rest-pose feet splayed outwards and they walked like ducks. yaw0: the rest foot's heading, from its toe bone.
    for (const S of ['L', 'R']) { const fi = r.foot[S], ti = sk.par.indexOf(fi), toe = ti >= 0 ? P[ti].clone().sub(P[fi]) : new THREE.Vector3(0, 0, 1);
      Object.assign(this.H['leg' + S], { yaw0: Math.atan2(toe.x, toe.z), out: S === 'L' ? 0.08 : -0.08, fq: new THREE.Quaternion() }); }
    this.legLen = this.H.legL.L1 + this.H.legL.L2;
    this.q = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
    this.fns = {}; const IKq = new THREE.Quaternion(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    // two-bone solve: elbow (or knee) position from the root, the target and a bend direction
    const elbowAt = (root, tgt, L1, L2, pole, out) => { const d = tmpA.copy(tgt).sub(root), len = Math.max(0.02, d.length()); d.multiplyScalar(1 / len); const dd = Math.min(len, L1 + L2 - 0.002), along = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - along * along)); tmpB.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(root).addScaledVector(d, along).addScaledVector(tmpB, h); };
    for (const S of ['L', 'R']) {
      const H = this.H[S], out = S === 'R' ? -1 : 1, Lg = this.H['leg' + S];
      // quest-store: when the hand (on a controller, or locked to a gun's grip) is further from the model's shoulder than its arm is
      // long, the arm stretches to reach it instead of stopping short: upper arm and forearm lengthen together, the hand keeps its size.
      // Your real arms are rarely the model's length, and a straight arm that ended short left the hands hanging off the guns.
      this.fns['up' + S] = (gp) => { if (!H.on) return null; if (S === 'R') H.pole.set(out * 0.42, -0.86, -0.28); else H.pole.set(out * 0.22, -0.95, -0.2);   // elbows hang: the gun arm's a little out, the support arm's under the handguard (they used to flare out sideways)
        // reach: the furthest your hands have got from the shoulders lately (shrinks 2 mm a second), so the arms take your arm length
        // and keep a natural elbow bend at shorter reaches, rather than only lengthening when a hand gets out of range
        const d = gp.distanceTo(H.wp), len = H.L1 + H.L2; this.reach = Math.max(d < len * 1.3 ? d : 0, (this.reach ?? len * 1.1) - (this.dt || 0) * 0.02);   // a long reach (a throw, a door) is not your arm length: it fades in seconds
        const k = Math.min(ARM_STRETCH, Math.max(1, this.reach * 0.97 / len, d / (len - 0.004))); sk.str[r.fore[S]] = sk.str[r.hand[S]] = k;
        elbowAt(gp, H.wp, H.L1 * k, H.L2 * k, H.pole, H.el); return align2(H.up0, H.pole0, tmpA.copy(H.el).sub(gp), tmpB.copy(H.pole), IKq).multiply(sk.restQ[r.up[S]]).clone(); };
      // quest-store: the forearm takes its roll from the hand (the back of the hand at rest -> the back of the hand now), not from the
      // elbow's bend direction. Rolled by the elbow, the right forearm ended up turned against the hand and the wrist looked twisted.
      this.fns['fo' + S] = (gp) => { if (!H.on) return null; return align2(H.fo0, H.b0, tmpA.copy(H.wp).sub(gp), H.b1, IKq).multiply(sk.restQ[r.fore[S]]).clone(); };
      this.fns['th' + S] = (gp) => { const kp = Lg.pole || _kneeFwd; elbowAt(gp, Lg.ft, Lg.L1, Lg.L2, kp, Lg.knee); return align2(Lg.d0, _kneeFwd, tmpA.copy(Lg.knee).sub(gp), kp, IKq).multiply(sk.restQ[r.thigh[S]]).clone(); };
      this.fns['sh' + S] = (gp) => align2(Lg.s0, _kneeFwd, tmpA.copy(Lg.ft).sub(gp), Lg.pole || _kneeFwd, IKq).multiply(sk.restQ[r.shin[S]]).clone();
    }
  }
  // where a downed officer's chest lies (ragdoll), for reaching him to revive or drag; null without a ragdoll
  ragPt(out) { return this.skin && this.skin.rag ? this.skin.rag.world(CHEST, out) : null; }
  poseSkin(headPos, yaw, hands, feetY, headQ, dt, o = {}) {
    this.dt = dt;
    const sk = this.skin, r = sk.role, hd = this.holder, W = this.W, Gt = this.G, fall = Gt.fall, fe = fall * fall * (3 - 2 * fall), down = fall > 0.35;
    if (o.down) Gt.lieY = Number.isFinite(feetY) ? feetY + 0.17 : headPos.y - 0.12; else if (fall <= 0) Gt.lieY = null;
    const lieY = Gt.lieY ?? (Number.isFinite(feetY) ? feetY + 0.17 : headPos.y - 0.12);   // getting up: stay on the floor where he lay, not at the new head height
    // falling and getting up: the knees give, then the body tips over backwards (and the reverse on a revive)
    const tip = Math.max(0, (fe - 0.25) / 0.75), wd = this.detailed ? SELF_BACK.wide : 1; hd.scale.set(wd, 1, wd); hd.rotation.set(-HP * tip, yaw + Math.PI, 0); hd.updateMatrix(); const hq = hd.quaternion, ihq = _q1.copy(_q3.setFromAxisAngle(UPY, yaw + Math.PI)).invert();
    const e = this.eye, fwd = a1.set(0, 0, 1).applyAxisAngle(UPY, yaw + Math.PI), pitch0 = headQ ? Math.asin(Math.max(-1, Math.min(1, a4.set(0, 0, -1).applyQuaternion(headQ).y))) : 0;
    const off = a2.set(e.x * wd, 0, e.z * wd + (this.back = this.detailed ? SELF_BACK.d + SELF_BACK.tilt * Math.max(0, Math.sin(-pitch0)) : 0)).applyAxisAngle(UPY, yaw + Math.PI);
    const standX = headPos.x - off.x, standZ = headPos.z - off.z, standY = (Number.isFinite(feetY) ? feetY : lieY) + (this.detailed ? SELF_BACK.up : 0);
    if (tip > 0) { const lx = headPos.x, lz = headPos.z; /* lying: the model's root at the head, the body along the floor behind it */ hd.position.set(standX + (lx - standX) * tip, standY + (lieY - standY) * tip, standZ + (lz - standZ) * tip); }
    else hd.position.set(standX, standY, standZ);   // your own body: 13 cm behind the eyes
    hd.updateMatrixWorld(true);
    // motion capture: another player or an AI officer going down plays a recorded death where he stood (and the same clip backwards,
    // quickly, as he is revived), instead of tipping over stiffly. Your own body keeps the old fall: your head is the camera.
    if (MOCAP.on() && !this.detailed && (o.down || fall > 0)) {
      // (the floor: the feet height last seen standing; a downed player's head height says little about it)
      if (!Gt.dead) { Gt.dead = { name: DEATHS[(this.deaths = (this.deaths || 0) + 1) % DEATHS.length], t: 0, x: standX, z: standZ, y: Number.isFinite(feetY) ? feetY : Number.isFinite(Gt.floorY) ? Gt.floorY : lieY - 0.17 }; }
      const D0 = Gt.dead, clip = MOCAP.clips[D0.name]; if (o.down) D0.t += dt; else D0.t = fall * clip.dur;
      // ragdoll (q219): revived, he gets up from where his body lies (it may have been dragged), blending back into the clip
      // the body's frame follows the ragdoll's hips (dragged off, it would leave the model's culling sphere behind and vanish)
      if (sk.rag && !sk.rag.out) { sk.rag.world(HIPS, a3); D0.x = a3.x; D0.z = a3.z; if (!o.down) sk.rag.release(0.35); }
      hd.rotation.set(0, yaw0Of(this, yaw) + Math.PI, 0); hd.scale.set(1, 1, 1); hd.position.set(D0.x, D0.y, D0.z); hd.updateMatrixWorld(true);
      // going down: 0.2 s of the clip, then limp, taking the shot's push; a teammate's drag (dragPin, game.js) holds him by the vest
      if (o.down && !D0.rag) { if (!sk.onSolved) trackSkin(sk, hd);
        if (D0.t >= 0.2 || this.dragPin) { D0.rag = true; if (ragBusy() && !this.dragPin) sk.onSolved = null; else { const r = new Rag(sk, hd, { anchor: new THREE.Vector3(D0.x, D0.y, D0.z), drift: 1.5 }), h = this.hitInfo; if (h && performance.now() - h.at < 3000) r.hit(h.pt, h.dir, h.dv); } } }
      if (o.down && this.dragPin && !sk.rag) new Rag(sk, hd, { anchor: new THREE.Vector3(D0.x, D0.y, D0.z), drift: 1.5 });
      if (sk.rag) sk.rag.setPin(o.down ? this.dragPin : null);
      const P = deathPose(D0.name, D0.t, this.dp || (this.dp = makePose())), R = MOCAP.R, L = this.legLen; W.clear();
      const set = (i, Dq) => { if (i >= 0) W.set(i, sk.rig(i, Dq, new THREE.Quaternion())); };
      set(r.hips, P.q[R.hips]); r.spine.forEach((i, k) => set(i, P.q[R['spine' + Math.min(2, Math.round(k * 2 / Math.max(1, r.spine.length - 1)))]])); set(r.neck, P.q[R.neck]); set(r.head, P.q[R.head]);
      for (const [c] of this.clav) W.delete(c);
      for (const S of ['L', 'R']) { this.H[S].on = false; sk.str[r.fore[S]] = sk.str[r.hand[S]] = 1; set(r.up[S], P.q[R['up' + S]]); set(r.fore[S], P.q[R['fore' + S]]); set(r.hand[S], P.q[R['hand' + S]]); set(r.thigh[S], P.q[R['thigh' + S]]); set(r.shin[S], P.q[R['shin' + S]]);
        if (r.foot[S] >= 0) set(r.foot[S], _q2.copy(P.q[R['foot' + S]]).multiply(_q3.setFromAxisAngle(UPY, -this.H['leg' + S].yaw0))); }
      sk.hipsOff.set(P.hips.x * L, P.hips.y * L, P.hips.z * L);
      sk.solve(W); return;
    }
    // q301: up again after a revive: every bone back to its rest turn first. The standing pose sets only the bones it moves; the hips
    // (and any other bone it leaves alone) kept the turn the death clip and the ragdoll gave them, so a revived officer walked with
    // his hips twisted
    if (Gt.dead && !o.down && fall <= 0) { Gt.dead = null; sk.bones.forEach((b, i) => b.quaternion.copy(sk.rq[i])); }
    // and again once a ragdoll still blending him back has let go
    if (sk.rag) this.ragWas = true; else if (this.ragWas) { this.ragWas = false; sk.bones.forEach((b, i) => b.quaternion.copy(sk.rq[i])); }
    if (Number.isFinite(feetY) && !o.down) Gt.floorY = feetY;
    const buckle = Math.min(1, fe / 0.25) * (1 - tip), drop = Math.max(o.down ? 0 : Math.max(0, Math.min(0.85, e.y - (this.detailed ? 0 : 0.12) - (headPos.y - feetY))), buckle * 0.55) * (1 - tip);   // others: a little slack, so a short player does not stand bent-kneed
    this.gaitFeet(dt, drop, feetY, o); sk.hipsOff.set(Gt.hipX, -drop - Gt.hipDrop, 0);
    // head: the headset's rotation in the model's frame; chest and spine take part of the pitch, and lean in a crouch
    const Dh = down ? _q2.identity() : _q2.copy(ihq).multiply(headQ || _q3.setFromAxisAngle(UPY, yaw)).multiply(_qPi);
    _eul.setFromQuaternion(Dh, 'YXZ'); const pitch = down ? 0 : _eul.x, lean = drop * 0.55 + Gt.lean;
    W.clear(); let n = 0; const Q = this.q;
    const sp = Q[n++].setFromAxisAngle(_ax, pitch * 0.3 + lean); r.spine.forEach((i, k) => W.set(i, sk.rig(i, _q3.identity().slerp(sp, (k + 1) / r.spine.length), Q[3 + Math.min(2, k)])));
    W.set(r.neck, sk.rig(r.neck, _q3.copy(sp).slerp(Dh, 0.5), Q[n++])); W.set(r.head, sk.rig(r.head, Dh, Q[n++]));
    for (const [c, d] of this.clav) W.set(c, sk.rig(c, _q4.copy(sp).multiply(d), new THREE.Quaternion()));   // level shoulders (see attachSkin), turned with the chest
    for (const [S, k] of [['L', 0], ['R', 1]]) {
      const H = this.H[S], h = hands[k]; H.on = !!h && !down;   // (down = mostly fallen over)
      if (H.on) {
        // a hand round a controller (or a grip) is a fist on its side: back of the hand faces out and a little up, knuckles forward
        const sx = S === 'R' ? 1 : -1; H.wq.copy(ihq).multiply(h.quat); const f1 = a3.set(0, -0.25, -1).normalize().applyQuaternion(H.wq), b1 = a4.set(sx * HAND_BACK[0], HAND_BACK[1], HAND_BACK[2]).normalize().applyQuaternion(H.wq);
        const knuckle = hd.worldToLocal(a2.set(sx * HAND_KN[0], HAND_KN[1], HAND_KN[2]).applyQuaternion(h.quat).add(h.pos)); H.wp.copy(knuckle).addScaledVector(f1, -H.palm);
        const Rh = align2(H.f0, H.b0, f1, b1, new THREE.Quaternion()); H.b1.copy(b1); W.set(r.hand[S], Rh.clone().multiply(sk.restQ[r.hand[S]]));
        W.set(r.up[S], this.fns['up' + S]); W.set(r.fore[S], this.fns['fo' + S]);
        const want = h.pose || GRIP, c = H.cur, kk = Math.min(1, dt * 22); c.i += (want.i - c.i) * kk; c.g += (want.g - c.g) * kk; c.t += (want.t - c.t) * kk;
        // each joint turns only about its finger's own bend axis (ax), so the finger never rolls about its length: keeping the back
        // of the hand as the roll reference twisted the fingers where the model's rest bend put a bone almost along that direction
        if (H.fingersAbs.length) H.fingersAbs.forEach((F, fi) => { const a = fi ? CURL[1] : CURL[0], v = fi ? c.g : c.i; let th = 0;
          F.joints.forEach((j, s) => { th += v * a[s]; _q3.setFromAxisAngle(F.ax, th); const t = a1.copy(F.sp).applyQuaternion(_q3);
            W.set(j.i, Rh.clone().multiply(align2(j.d, F.ax, t, F.ax, new THREE.Quaternion())).multiply(sk.restQ[j.i])); }); });
        else H.fingers.forEach((ch, fi) => { const a = fi ? CURL[1] : CURL[0], v = fi ? c.g : c.i; ch.forEach((j, s) => sk.bones[j.i].quaternion.copy(sk.rq[j.i]).multiply(_q3.setFromAxisAngle(j.ax, v * a[s]))); });
        if (H.thumbAbs) { const Tt = H.thumbAbs; let th = 0.15;
          Tt.joints.forEach((j, s) => { th += c.t * [0.5, 0.45, 0.4][s];
            _q3.setFromAxisAngle(Tt.ax, th * Tt.sgn * TH_SIGN); const t = a1.copy(Tt.base).applyQuaternion(_q3), bb = a2.copy(H.bK).applyQuaternion(_q3);
            W.set(j.i, Rh.clone().multiply(align2(j.d, H.bK, t, bb, new THREE.Quaternion())).multiply(sk.restQ[j.i])); }); }
        else H.thumb.forEach((j, s) => sk.bones[j.i].quaternion.copy(sk.rq[j.i]).multiply(_q3.setFromAxisAngle(j.ax, c.t * [0.35, 0.65, 0.55][s])));   // wraps round a grip
      } else { sk.str[r.fore[S]] = sk.str[r.hand[S]] = 1; for (const i of [r.up[S], r.fore[S], r.hand[S]]) W.set(i, sk.rig(i, _q3.identity(), new THREE.Quaternion())); }
      W.set(r.thigh[S], this.fns['th' + S]); W.set(r.shin[S], this.fns['sh' + S]);
      if (!down && r.foot[S] >= 0) { const Lg = this.H['leg' + S];
        // motion capture: the foot's own roll (heel strike, toe off), turned by any lag from turning on the spot
        // (the model's rest foot is first turned to face forward: its own rest heading yaw0 would otherwise add to the recorded one)
        if (Gt.mocap) W.set(r.foot[S], sk.rig(r.foot[S], Lg.fq.setFromAxisAngle(UPY, -Gt.lag).multiply(this.mp.q[MOCAP.R['foot' + S]]).multiply(_q3.setFromAxisAngle(UPY, -Lg.yaw0)), new THREE.Quaternion()));
        else W.set(r.foot[S], Lg.fq.setFromAxisAngle(UPY, Lg.out - Lg.yaw0 - Gt.lag).multiply(sk.restQ[r.foot[S]])); }   // feet left behind by a turn keep their old heading too
    }
    sk.solve(W);
  }
  // Feet for the leg solve, in the model's frame (+z forward, -x its right): a stride cycle from the real ground velocity (so forward,
  // backward and sideways all step the right way, and the step length matches the speed), steps when turning on the spot,
  // weight shifts when standing, a kick, and each foot set on its own ground (stairs, slopes) with the hips lowered to reach.
  gaitFeet(dt, drop, feetY, o) {
    const Gt = this.G, Hl = this.H.legL, Hr = this.H.legR, hd = this.holder, wd = this.detailed ? SELF_BACK.wide : 1, th = hd.rotation.y, c = Math.cos(th), s = Math.sin(th);
    const lvx = (Gt.vx * c - Gt.vz * s) / wd, lvz = (Gt.vx * s + Gt.vz * c) / wd, spd = Gt.spd, still = o.down || Gt.fall > 0.05;
    const scale = o.stride ?? 1, w = still ? 0 : Math.min(1, spd / 0.9), run = Math.max(0, Math.min(1, (spd - 2.2) / 1.6)), lowK = drop > 0.25 ? 0.75 : 1;
    // stride length and walking direction ease in and out, so a bot that stops, starts or sidesteps does not snap its feet
    const At = still || spd < 0.15 ? 0 : Math.min(0.4, 0.1 + spd * 0.15) * scale * lowK, a0 = Gt.amp || 0; Gt.amp = a0 + (At - a0) * Math.min(1, dt * (At > a0 ? 8 : 5));
    const A = Gt.amp < 0.004 ? 0 : Gt.amp; let dx = Gt.dx ?? 0, dz = Gt.dz ?? 1;
    if (spd > 0.05) { const kd = Math.min(1, dt * 8); dx += (lvx / (spd / wd) - dx) * kd; dz += (lvz / (spd / wd) - dz) * kd; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; Gt.dx = dx; Gt.dz = dz; }
    // a foot is planted for ST of each cycle and slides back at exactly the ground speed (no skating), then swings forward
    const ST = 0.62 - 0.17 * run;
    if (A > 0 && spd > 0.05) Gt.ph += 2 * Math.PI * (spd * ST / (2 * Math.max(0.06, A / scale))) * dt;
    // turning on the spot: the feet stay put while the body turns, then step round to catch up
    if (A > 0 || still) Gt.lag *= Math.exp(-dt * 8);
    else if (Math.abs(Gt.lag) > 0.45 && Gt.step <= 0) Gt.step = 0.42;
    if (Gt.step > 0) { Gt.step -= dt; Gt.lag *= Math.exp(-dt * 9); }
    Gt.w = (Gt.w || 0) + (w - (Gt.w || 0)) * Math.min(1, dt * 6); const lift = (0.06 + 0.09 * run) * Gt.w * lowK * scale, sh = Gt.step > 0 ? Math.sin(Math.PI * (1 - Gt.step / 0.42) * 2) : 0;
    const shift = A > 0 || still ? 0 : Math.sin(Gt.idle * 0.33);   // standing: weight on one leg, then the other
    Gt.hipX = (A > 0 ? 0.025 * Math.sin(Gt.ph) * Gt.w : 0.02 * shift); Gt.lean = (0.1 * run + 0.04 * Gt.w) * Math.max(0, dz) - 0.05 * Gt.w * Math.max(0, -dz);
    const kick = Gt.kick > 0 ? Math.sin(Math.PI * (1 - Gt.kick / 0.5)) : 0; if (Gt.kick > 0) Gt.kick -= dt;
    // motion capture (quest-store, 8 Dec 2026): the feet follow recorded walking, running and standing, blended by speed and
    // direction (js/mocap.js); the leg solve below still bends the knees to reach them, so stairs, crouching and any leg length work.
    // Off for your own body when you choose (o.ownLegs false), while falling, and until the clips have loaded.
    Gt.mocap = MOCAP.on() && !still && o.mocap !== false;
    if (Gt.mocap) {
      const P = locomote(this.ms || (this.ms = {}), this.mp || (this.mp = makePose()), dt, lvx, lvz, drop > 0.25 ? 1 : 0, 'aim', this.legLen * scale), R = MOCAP.R, L = this.legLen;
      const cl = Math.cos(Gt.lag), sl = Math.sin(Gt.lag);
      for (let k = 0; k < 2; k++) {
        const Lg = k ? Hr : Hl, S = k ? 'R' : 'L', f = Lg.ft.copy(Lg.foot).addScaledVector(P.feet[k], L * scale), x0 = f.x, z0 = f.z;
        f.x = x0 * cl - z0 * sl; f.z = x0 * sl + z0 * cl;
        if (k === 1 && kick) { f.z += 0.55 * kick; f.y += 0.5 * kick; }
        // the knee points where the recorded thigh points it (feet turned out in the rifle stance turn the knees with them)
        (Lg.pole || (Lg.pole = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(P.q[R['thigh' + S]]).applyAxisAngle(UPY, -Gt.lag);
        Gt.feet[k].copy(f);
      }
      // hips: the sway and bob only (the height comes from your real head height)
      Gt.hy = (Gt.hy ?? P.hips.y) + (P.hips.y - (Gt.hy ?? P.hips.y)) * Math.min(1, dt * 1.5);
      Gt.hipX = P.hips.x * L; Gt.lean = 0; Gt.hipDrop = -(P.hips.y - Gt.hy) * L;
    } else { Hl.pole = Hr.pole = null; }
    if (!Gt.mocap) {
    const cl = Math.cos(Gt.lag), sl = Math.sin(Gt.lag);
    for (let k = 0; k < 2; k++) {
      const Lg = k ? Hr : Hl, sg = k ? -1 : 1, ph = Gt.ph + (k ? Math.PI : 0), f = Lg.ft.copy(Lg.foot);
      const x0 = f.x, z0 = f.z; f.x = x0 * cl - z0 * sl; f.z = x0 * sl + z0 * cl;   // feet left behind by a turn
      const u = ((ph / (2 * Math.PI)) % 1 + 1) % 1; let off, up = 0;
      if (u < ST) off = 1 - 2 * u / ST; else { const t = (u - ST) / (1 - ST); off = -1 + 2 * t * t * (3 - 2 * t); up = Math.sin(Math.PI * t); }
      f.x += dx * A * off; f.z += dz * A * off; f.y += lift * up + (Gt.step > 0 ? Math.max(0, k ? -sh : sh) * 0.08 : 0);
      if (shift) { const relax = Math.max(0, k ? -shift : shift); f.y += 0.035 * relax; f.z += 0.05 * relax; }
      if (k === 1 && kick) { f.z += 0.55 * kick; f.y += 0.5 * kick; }   // the right boot into the door
      Gt.feet[k].copy(f);
    }
    }
    // stairs and slopes: drop each foot to the ground under it; the hips come down to the lower one
    if (!Gt.mocap) Gt.hipDrop = 0;
    if (GROUND.y && !still && Number.isFinite(feetY)) {
      let lo = 0; const d = [0, 0];
      for (let k = 0; k < 2; k++) { const f = (k ? Hr : Hl).ft, wpos = a3.copy(f).applyMatrix4(hd.matrixWorld), gy = GROUND.y(wpos.x, wpos.z, feetY + 0.5); d[k] = gy === null || !Number.isFinite(gy) ? 0 : Math.max(-0.45, Math.min(0.45, gy - feetY)); lo = Math.min(lo, d[k]); }
      Hl.ft.y += d[0]; Hr.ft.y += d[1]; Gt.sink += (lo - Gt.sink) * Math.min(1, dt * 10); Gt.hipDrop = -Gt.sink;
    }
    if (!Gt.mocap) Gt.hipDrop += A > 0 ? (A * A) / (this.legLen * 2) + Math.abs(Math.sin(Gt.ph)) * 0.015 * Gt.w : 0;
  }
  kick() { this.G.kick = 0.5; }
  // hands: [left, right], each { pos, quat, pose? } or null. o: { down, stride (0..1, your own legs walk smaller) }
  update(headPos, yaw, hands, feetY, headQ, o = {}) {
    const s = Math.sin(yaw), c = Math.cos(yaw), now = performance.now(), dt = Math.min(0.1, (now - this.lastT) / 1000); this.lastT = now;
    const Gt = this.G; if (o.down === undefined) o.down = !Number.isFinite(feetY);   // no feet height given: lying down
    if (Gt.last) { const vx = (headPos.x - Gt.last.x) / Math.max(dt, 1e-3), vz = (headPos.z - Gt.last.z) / Math.max(dt, 1e-3), k = Math.min(1, dt * 7); if (Math.hypot(vx, vz) < 12) { Gt.vx += (vx - Gt.vx) * k; Gt.vz += (vz - Gt.vz) * k; } } else Gt.last = new THREE.Vector3();
    Gt.last.copy(headPos); Gt.spd = Math.hypot(Gt.vx, Gt.vz); Gt.idle += dt;
    if (Gt.lastYaw !== null) { let dy = yaw - Gt.lastYaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; Gt.lag = Math.max(-1.2, Math.min(1.2, Gt.lag - dy)); } Gt.lastYaw = yaw;
    Gt.fall = Math.max(0, Math.min(1, Gt.fall + (o.down ? dt / 0.75 : -dt / 0.95)));
    if (this.skin) { this.poseSkin(headPos, yaw, hands, feetY, headQ, dt, o); this.goggles(o.nvg ?? GOG.night, dt); }
    // a recorded death lays the body where he stood, away from his head: the vest gear (placed from the head) hides until he is up
    this.torso.visible = !(this.skin && Gt.dead);
    const tb = 0.05 + (this.back || 0) - (this.detailed && this.skin ? SELF_BACK.gear : 0); this.torso.position.set(headPos.x + s * tb, headPos.y + (this.detailed ? SELF_BACK.up + (this.skin ? SELF_BACK.gup : 0) : 0), headPos.z + c * tb); this.torso.rotation.y = yaw; this.legs.position.copy(this.torso.position); this.legs.rotation.y = yaw; this.legs.visible = !this.skin && headPos.y - feetY > 1.25; this.blob.position.set(this.torso.position.x, feetY + 0.024, this.torso.position.z); this.blob.visible = Number.isFinite(feetY);   // vest gear moves back with the body, matching the grab zones (bodyPt), and turns with it
    this.arms.forEach((a, i) => {
      if (a.off) return; const h = hands[i]; a.up.visible = a.fore.visible = a.glove.visible = !!h; if (!h) return;
      const sh = a1.set(a.sx * 0.21, -0.24, 0.13).applyAxisAngle(UPY, yaw).add(headPos); a.glove.position.copy(h.pos); a.glove.quaternion.copy(h.quat).multiply(_q2.setFromAxisAngle(a4.set(0, 0, 1), -a.sx * 1.05)); if (this.detailed && h.pose) poseHand(a.glove, h.pose, dt);
      const wrist = a2.set(0, -0.012, 0.13).applyQuaternion(h.quat).add(h.pos), dir = a3.copy(wrist).sub(sh), d = Math.max(0.05, dir.length()); dir.multiplyScalar(1 / d);
      const L1 = 0.3, L2 = 0.29, dd = Math.min(d, L1 + L2 - 0.005), along = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), out = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      const pole = a4.set(a.sx * 0.55 * c + 0.35 * s, -0.8, -a.sx * 0.55 * s + 0.35 * c); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const el = pole.multiplyScalar(out).addScaledVector(dir, along).add(sh);
      this.limb(a.up, sh, el); this.limb(a.fore, el, wrist);
    });
  }
  limb(m, p, q) { const d = _v.copy(q).sub(p), len = Math.max(0.01, d.length()); m.position.copy(p).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UPY, d.multiplyScalar(1 / len)); m.scale.set(1, len, 1); }
}

// (q305) the role gear another player can hold, in the order game.js sends it
const PROP_KEYS = ['sledge', 'shield', 'shotgun', 'drone'];
export class Officer {   // another player
  constructor(name, tag) {
    this.g = new THREE.Group();
    this.head = merge([[SPH(0.125), 0x20242a, 0, 0.01, 0], [BOX(0.2, 0.06, 0.03), 0x0a0a0a, 0, 0.0, -0.11], [BOX(0.15, 0.09, 0.02), 0xc79a7b, 0, -0.06, -0.1], [BOX(0.27, 0.06, 0.1), 0x15181d, 0, 0.0, 0]], 'plastic');
    this.body = new Body();
    this.items = [0, 1].map(() => { const g = new THREE.Group(), r = makeRifle(false, 'lod'), p = makePistol(false, 'lod'), m = makeMag('rifle', false); r.visible = p.visible = m.visible = false; g.add(r, p, m); g.userData = { items: [null, r, p, m] }; return g; });
    this.tag = tag; tag.position.y = 0.3; this.head.add(tag);
    this.g.add(this.head, this.body.g, ...this.items); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.hp = [{ pos: new THREE.Vector3(), quat: new THREE.Quaternion() }, { pos: new THREE.Vector3(), quat: new THREE.Quaternion() }];
  }
  // A snapshot arrives ~15 times a second; tick() draws the officer a little in the past, between two poses, so he moves smoothly
  // instead of hopping (and the legs see a steady speed to step to). Each pose carries the time its sender took it (ts, their clock,
  // ms): poses are placed on that timeline, not on when they happened to arrive, so network jitter and the sender's 20 Hz against
  // the room's 15 Hz no longer show as stutter. A repeat of the same pose is skipped. (Poses without ts fall back to arrival time.)
  set(h, l, r, items, down, ts, pp = null) {
    if (!h) return; const now = performance.now() / 1000, sm = this.smp || (this.smp = []); let t = now;
    if (Number.isFinite(ts)) {
      const last = sm[sm.length - 1]; if (last && last.ts === ts) { last.items = items; last.down = !!down; last.pp = pp; return; }
      const off = now - ts / 1000;   // arrival minus sending: the delay, plus the clocks' difference
      if (this.off == null || Math.abs(off - this.off) > 2) { this.off = off; sm.length = 0; }   // first pose, or the sender restarted
      else this.off = off < this.off ? off : this.off + (off - this.off) * 0.01;   // the quickest arrival, creeping up if the link slows
      t = ts / 1000 + this.off;
      if (last && t <= last.t) return;
    }
    sm.push({ t, ts, h: h.slice(), l: l ? l.slice() : null, r: r ? r.slice() : null, items, down: !!down, pp }); while (sm.length > 10) sm.shift();
    if (sm.length === 1) this.tick(0, now);
  }
  tick(dt, now = performance.now() / 1000) {
    const sm = this.smp; if (!sm || !sm.length) return;
    const stamped = sm[sm.length - 1].ts != null, gap = sm.length > 1 ? Math.min(0.25, Math.max(0.04, (sm[sm.length - 1].t - sm[0].t) / (sm.length - 1))) : 0.067;
    const rt = stamped ? now - 0.12 : now - gap * 1.25;   // stamped: 120 ms behind the quickest arrival rides out jitter up to that
    let a = sm[0], b = sm[0]; for (let i = 0; i < sm.length - 1; i++) if (sm[i].t <= rt) { a = sm[i]; b = sm[i + 1]; }
    let ext = 1;   // a pose running late: carry on the last step's movement for up to 0.1 s rather than freeze and then jump
    if (rt >= sm[sm.length - 1].t) { if (stamped && sm.length > 1) { a = sm[sm.length - 2]; b = sm[sm.length - 1]; ext = Math.min(1 + 0.1 / Math.max(0.03, b.t - a.t), (rt - a.t) / (b.t - a.t)); } else a = b = sm[sm.length - 1]; }
    const u = b === a ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))), jump = Math.hypot(b.h[0] - a.h[0], b.h[2] - a.h[2]) > 3;   // a respawn or teleport: no sliding across the map
    const k = jump ? 1 : u, kp = jump ? 1 : Math.max(u, ext > 1 ? ext : u), lp = (x, y) => x + (y - x) * kp;
    this.head.position.set(lp(a.h[0], b.h[0]), lp(a.h[1], b.h[1]), lp(a.h[2], b.h[2])); this.head.quaternion.set(a.h[3], a.h[4], a.h[5], a.h[6]).slerp(this.q.set(b.h[3], b.h[4], b.h[5], b.h[6]), k); this.e.setFromQuaternion(this.head.quaternion, 'YXZ');
    const hands = [0, 1].map(i => { const g = this.items[i], A = i ? a.r : a.l, B = i ? b.r : b.l, X = B || A; g.visible = !!X; if (!X) return null; const o = this.hp[i], P = A && B ? A : X;
      o.pos.set(lp(P[0], X[0]), lp(P[1], X[1]), lp(P[2], X[2])); o.quat.set(P[3], P[4], P[5], P[6]).slerp(_q.set(X[3], X[4], X[5], X[6]), k); g.position.copy(o.pos); g.quaternion.copy(o.quat);
      g.userData.items.forEach((m, j) => { if (m) m.visible = j === (b.items ? b.items[i] : 0); });
      // (q305) the role gear in this hand (ram, shield, shotgun, drone), placed against the hand as the holder sees it
      { const pp = b.pp && b.pp[0] === i ? b.pp : null, P = g.userData.props || (g.userData.props = {}), k = pp ? PROP_KEYS[pp[1]] : null;
        if (k && !P[k] && Officer.prop) { P[k] = Officer.prop(k); g.add(P[k]); }
        for (const n in P) P[n].visible = n === k;
        if (k && P[k]) { P[k].position.set(pp[2], pp[3], pp[4]); P[k].quaternion.set(pp[5], pp[6], pp[7], pp[8]).normalize(); } }
      // level of detail: performance mode keeps teammates on the light guns; quality mode swaps in the detailed one up close (2.5 m in, 3.5 m out)
      for (const m of g.userData.items) if (m && m.visible && m.userData.detail) { const d = o.pos.distanceTo(GUN_LOD.eye), on = GUN_LOD.quality && (m.userData.hi ? d < GUN_LOD.far : d < GUN_LOD.near); if (on !== !!m.userData.hi) m.userData.detail(on); }
      return o; });
    const hp = this.head.position, gy = GROUND.y ? GROUND.y(hp.x, hp.z, hp.y - (b.down ? 0.1 : 0.9)) : null, feet = gy !== null && Number.isFinite(gy) && hp.y - gy < 2.2 ? gy : hp.y - (b.down ? 0.3 : 1.7);
    this.body.update(hp, this.e.y, hands, feet, this.head.quaternion, { down: b.down, nvg: b.nvg ?? GOG.night });
    if (this.body.skin && !this.hid) { this.hid = true; this.head.material = new THREE.MeshBasicMaterial({ visible: false }); }
  }
}

export class Bomb {
  constructor(x, y, z, wires, order, yaw = 0) {
    const g = this.g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;   // wires face the open side
    this.box = merge([[BOX(0.34, 0.1, 0.22), 0x2b2b2b, 0, 0.05, 0], [BOX(0.3, 0.02, 0.02), 0x8a1c1c, 0, 0.11, 0.1], [BOX(0.3, 0.02, 0.02), 0x8a1c1c, 0, 0.11, 0]], 'plastic'); g.add(this.box);
    // each wire: over the top of the timer box and down its front (a group: hidden whole once cut)
    const T = BOMB_TOP, F = BOMB_FRONT, n = wires.length;
    this.wires = wires.map((c, i) => { const w = new THREE.Group(), m = sheen({ color: WIRE_HEX[c] }, 'plastic'), x = (i - (n - 1) / 2) * 0.06;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, F - 0.02), m); top.position.set(0, 0, -(F - 0.02) / 2 + 0.008); w.add(top);
      const down = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.06, 0.014), m); down.position.set(0, -0.03, 0.008); w.add(down);
      w.position.set(x, T + 0.007, F + 0.002); g.add(w); return w; });
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const k = c.getContext('2d'); k.fillStyle = '#111'; k.fillRect(0, 0, 256, 96); k.fillStyle = '#fff'; k.font = 'bold 30px sans-serif'; k.fillText('CUT', 10, 58);
    order.forEach((wi, n) => { k.fillStyle = '#' + WIRE_HEX[wires[wi]].toString(16).padStart(6, '0'); k.fillRect(90 + n * 80, 20, 60, 56); k.fillStyle = '#000'; k.fillText(String(n + 1), 110 + n * 80, 60); });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.075), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })); lab.rotation.x = -HP; lab.position.set(0, T + 0.004, -0.045); g.add(lab);
    this.led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff0000 })); this.led.position.set(0.13, T + 0.008, 0.02); g.add(this.led);
    if (bombModel) this.useModel(); else bombWait.push(this);
    this.defused = false;
  }
  useModel() { if (!this.box) return; this.g.remove(this.box); this.box = null; const m = bombModel.clone(); m.userData.bombBody = true; this.g.add(m); }
  wirePos(i, out) { return this.wires[i].getWorldPosition(out); }
  set(cutMask, defused) { this.wires.forEach((w, i) => { w.visible = cutMask[i] !== '1'; }); this.defused = !!defused; this.led.material.color.set(defused ? 0x00ff40 : 0xff0000); }
  // a timed bomb's own clock (the bank vault's): s = seconds left, -2 = not started yet, -1 = not a timed bomb
  timer(s) {
    if (s === -1 || s === undefined) return; this.left = s;
    if (!this.clock) { const c = document.createElement('canvas'); c.width = 128; c.height = 48; this.clockC = c; const t = new THREE.CanvasTexture(c);
      this.clock = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.052), new THREE.MeshBasicMaterial({ map: t })); this.clock.rotation.x = -HP; this.clock.position.set(-0.09, BOMB_TOP + 0.007, -0.05); this.g.add(this.clock); this.shown = null; }
    const txt = this.defused ? 'SAFE' : s < 0 ? '--:--' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); if (txt === this.shown) return; this.shown = txt;
    const k = this.clockC.getContext('2d'); k.fillStyle = '#100'; k.fillRect(0, 0, 128, 48); k.fillStyle = this.defused ? '#3f6' : '#ff2a2a'; k.font = 'bold 36px monospace'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(txt, 64, 26); this.clock.material.map.needsUpdate = true;
  }
}

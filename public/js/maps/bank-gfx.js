// Bank scenery: the banking hall itself is the model ("The Bank Hall" by Veterock, CC BY 4.0, prepared by tools/bank_kit.py: its
// own textures, the parts that lost theirs re-dressed); this builds the rest: the street along the front with its pavements and a
// crossing, the porch floor under the entrance landing and the stone piers along it, the side and back alleys, the neighbouring
// blocks, the wings' sandstone outsides and roofs, the city beyond; inside the wings, the vault's round door. Two looks: day, night.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { skylineMat, tower } from './skyline.js';
import { H, LAND, PORCH, PIERS, BACK, EAST, WEST, BLOCKS, HALL, VAULT } from '../core/maps/bank.js';

let tod = 'day', glowMats = [], signs = [];
// lamps: [x, y, z, intensity, range]: the hall's chandeliers down the middle, the porch, the wings, the basement
const LAMPS = [[20, 9, 20, 16, 30], [20, 9, 45, 16, 30], [20, 9, 68, 14, 28], [20, 2.9, 3, 6, 12], [48, 3.0, 60, 6, 12], [-5, 3.0, 66, 6, 12], [20, 3.0, 84, 6, 12],
  [20, -0.7, 82, 5, 12], [27, -0.7, 91, 5, 10]];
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

export default {
  get env() { return tod === 'night' ? NIGHT : DAY; },
  envs: { day: DAY, night: NIGHT },
  setTod(t) { tod = t === 'night' ? 'night' : 'day'; },
  load() {
    return new Promise(res => new ObfLoader().load('models/bank/hall.glb', g => {
      glowMats = [];
      g.scene.traverse(o => { if (!o.isMesh) return; const m = o.material;
        m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m);
        if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
        if (m.emissive && m.emissive.getHex()) glowMats.push(m);
        o.receiveShadow = true; o.castShadow = false; o.matrixAutoUpdate = false; o.updateMatrix(); });
      res(g.scene);
    }, undefined, () => res(null)));
  },
  noshade: { roadline: 1, star: 1 }, noCast: ['asphalt', 'pavement', 'roadline', 'porchFloor', 'alley', 'roofB'],
  tread: 'marble',
  outer: () => 'sandstone',
  inner: w => w.f < 0 ? 'vaultwall' : 'plaster',
  door: d => d.exterior || d.f < 0 ? 'steel' : 'door',   // the basement's doors are steel (the vault's behind its round door)
  mats(M) {
    if (M.sandstone) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      asphalt: S(tex('#3b3d40', 9000), 'matte'), pavement: S(tex('#b9b4aa', 3000, grid(2, 2, 'rgba(70,66,58,0.35)')), 'satin'), roadline: sheen({ color: 0xeeeeea }, 'matte'),
      alley: S(tex('#8e8a82', 4000, grid(1, 1, 'rgba(50,48,44,0.3)')), 'matte'), porchFloor: S(tex('#dcd8cf', 1200, grid(1, 1, 'rgba(90,86,78,0.35)')), 'satin'),
      sandstone: S(tex('#c49a6c', 1600, grid(1, 3, 'rgba(110,78,48,0.35)', true)), 'satin'), pierStone: S(tex('#d8cdb8', 900, grid(1, 4, 'rgba(120,110,90,0.3)')), 'satin'),
      roofB: S(tex('#5d5f62', 2000), 'matte'), bldgDay: S(tex('#a79c8c', 1200, grid(4, 8, 'rgba(40,46,58,0.55)')), 'satin'), bldgDark: S(tex('#6f747a', 1200, grid(4, 8, 'rgba(20,24,30,0.6)')), 'satin'),
      epoxy: S(tex('#8c9196', 1500, grid(1, 1, 'rgba(0,0,0,0.06)')), 'satin'), vaultwall: S(tex('#9aa0a4', 800, grid(2, 2, 'rgba(40,44,48,0.3)')), 'metal'),
      vaultsteel: sheen({ color: 0xb7bcc2 }, 'metal'), bronze: sheen({ color: 0x8a6232 }, 'metal'),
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
    flat('asphalt', -400, 460, -400, -5, -0.01, 0.06); flat('pavement', -24, 70, -5, HALL.z0, 0.002, 0.25);
    for (let x = -20; x < 68; x += 6) flat('roadline', x, x + 3, -12.15, -11.85, 0.004);
    for (let x = 16; x < 25; x += 1.2) flat('roadline', x, x + 0.6, -10.5, -5.4, 0.005);
    flat('alley', -24, 70, HALL.z0, 108, -0.005, 0.12);
    // ---- the porch under the entrance landing: its floor (the model has none there) and the stone piers along the street ----
    flat('porchFloor', PORCH.x0, PORCH.x1, PORCH.z0, PORCH.z1, 0.003, 0.5); flat('porchFloor', 16.2, 23.8, PORCH.z1, 11.6, 0.003, 0.5);
    for (const [a, c] of PIERS) b('pierStone').box(a, c, 0, LAND, PORCH.z0 - 0.3, PORCH.z0 + 0.6, 'xXzZ', 0.5);
    b('pierStone').box(PORCH.x0, PORCH.x1, LAND - 0.45, LAND, PORCH.z0 - 0.35, PORCH.z0 + 0.62, 'yzZxX', 0.5);   // the beam over the piers
    // the bank's name over the porch
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.9), sign("MERCHANTS' EXCHANGE BANK", '#c9b48a', '#2a1d10')); m.position.set(20, LAND - 0.22, PORCH.z0 - 0.36); m.rotation.y = Math.PI; root.add(m); }
    // ---- the wings: sandstone outsides (the engine's walls), flat roofs ----
    for (const W of [BACK, EAST, WEST]) { b('roofB').box(W.x0 - 0.15, W.x1 + 0.15, H, H + 0.25, W.z0 - 0.15, W.z1 + 0.15, 'xXYzZ', 0.2); b('sandstone').box(W.x0 - 0.2, W.x1 + 0.2, H + 0.25, H + 0.7, W.z0 - 0.2, W.z0 - 0.05, 'xXYzZ', 0.5); }
    // ---- the vault's round door, swung open against the antechamber wall, its frame round the doorway ----
    { const y = -H + 1.25, g = new THREE.Group(), ms = sheen({ color: 0xb7bcc2 }, 'metal'), mb = sheen({ color: 0x8a6232 }, 'metal');
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 10, 32), ms); ring.rotation.y = Math.PI / 2; ring.position.set(VAULT.x0 - 0.12, y, 91); g.add(ring);
      const door = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.45, 32), ms); door.rotation.x = Math.PI / 2; door.position.set(VAULT.x0 - 1.0, y, 92.9); g.add(door);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16), mb); hub.rotation.x = Math.PI / 2; hub.position.set(VAULT.x0 - 1.0, y, 92.62); g.add(hub);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), mb); sp.position.set(VAULT.x0 - 1.0, y, 92.6); sp.rotation.z = k * Math.PI / 3; g.add(sp); }
      g.traverse(o => { o.castShadow = true; }); root.add(g); }
    // ---- the neighbouring blocks and the city beyond ----
    const night = tod === 'night', bm = night ? skylineMat() : null;
    for (const [x0, x1, z0, z1] of BLOCKS) { if (night) { const t = tower(x1 - x0, 24, z1 - z0, bm); t.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); root.add(t); } else b('bldgDay').box(x0, x1, 0, 24, z0, z1, 'xXYzZ', 0.08); }
    { const m = night ? bm : sheen({ map: tex('#8f8c86', 1500, grid(6, 12, 'rgba(40,46,58,0.5)')) }, 'satin');
      for (const [x, z, w, h, d] of [[-60, -60, 30, 60, 30], [10, -70, 40, 48, 26], [70, -64, 34, 70, 30], [120, 30, 30, 54, 40], [-80, 40, 36, 44, 40], [20, 150, 50, 50, 30], [-50, 140, 30, 66, 30], [100, 140, 40, 40, 30]]) {
        const t = night ? tower(w, h, d, m) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), m); t.position.set(x, 0, z); root.add(t); } }
    for (const [x, z, r, h] of [[-260, -300, 150, 34], [280, -280, 160, 40], [60, 340, 170, 30]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillM); m.position.set(x, h / 2 - 3, z); hills.add(m); }
  },
};
